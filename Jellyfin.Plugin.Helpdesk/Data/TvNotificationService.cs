using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Session;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>
/// Avvisa dei nuovi messaggi le app senza la chat (TV), con il breve avviso a schermo previsto da Jellyfin.
/// Mai durante la riproduzione: i messaggi aspettano la fine del video o la prossima apertura dell'app.
/// L'avviso dura pochi secondi, quindi finché un messaggio resta non letto viene ricordato ancora
/// <see cref="MaxRepeats"/> volte, ogni volta che la TV torna disponibile.
/// </summary>
public sealed class TvNotificationService(
    ChatStore store,
    ChatClients chatClients,
    ISessionManager sessionManager,
    IUserManager userManager,
    IServerConfigurationManager configuration,
    ILogger<TvNotificationService> logger) : BackgroundService
{
    private const int MaxSingleMessages = 3;
    private const int MaxTextLength = 100;
    private const int MaxRepeats = 2;

    // Dopo un riavvio dà tempo alle pagine web di farsi riconoscere da ChatClients.
    private static readonly TimeSpan _startDelay = TimeSpan.FromSeconds(60);

    // Più lungo della durata di un avviso (3,5 s), così non si accavallano.
    private static readonly TimeSpan _interval = TimeSpan.FromSeconds(4);

    // Evita di comparire tra un episodio e il successivo o mentre l'app si sta aprendo.
    private static readonly TimeSpan _idleTime = TimeSpan.FromSeconds(10);

    private static readonly TimeSpan _repeatGap = TimeSpan.FromMinutes(30);

    // Da quando ogni sessione è ferma, e se in questo periodo è già stata controllata.
    private Dictionary<string, (DateTime Since, bool Checked)> _idle = [];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(_startDelay, stoppingToken).ConfigureAwait(false);
            using var timer = new PeriodicTimer(_interval);
            do
            {
                try
                {
                    await CheckSessions(stoppingToken).ConfigureAwait(false);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    // Un errore qui non deve fermare il server.
                    logger.LogError(ex, "jellyfin-helpdesk: controllo delle notifiche TV non riuscito");
                }
            }
            while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
        }
        catch (OperationCanceledException)
        {
            // Arresto del server.
        }
    }

    private async Task CheckSessions(CancellationToken cancellationToken)
    {
        if (!Plugin.Settings.TvNotifications)
        {
            _idle = [];
            return;
        }

        var now = DateTime.UtcNow;
        var idle = sessionManager.Sessions.Where(CanNotify).DistinctBy(s => s.Id).ToList();
        _idle = idle.ToDictionary(s => s.Id, s => _idle.TryGetValue(s.Id, out var known) ? known : (now, false));

        foreach (var session in idle)
        {
            var (since, alreadyChecked) = _idle[session.Id];
            if (now - since < _idleTime)
            {
                continue;
            }

            try
            {
                await Notify(session, !alreadyChecked, cancellationToken).ConfigureAwait(false);
                _idle[session.Id] = (since, true);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Es. connessione caduta: si riprova dopo una nuova attesa.
                _idle[session.Id] = (now, alreadyChecked);
                logger.LogDebug(ex, "jellyfin-helpdesk: avviso non consegnato a {Device}", session.DeviceName);
            }
        }
    }

    private bool CanNotify(SessionInfo session) =>
        session.UserId != Guid.Empty
        && !string.IsNullOrEmpty(session.DeviceId)
        && session.NowPlayingItem is null
        && session.SupportedCommands.Contains(GeneralCommandType.DisplayMessage)
        && session.SessionControllers.Any(c => c.IsSessionActive)
        && !chatClients.IsActive(session.DeviceId);

    private async Task Notify(SessionInfo session, bool justAvailable, CancellationToken cancellationToken)
    {
        if (userManager.GetUserById(session.UserId) is not { } user)
        {
            return;
        }

        var notice = store.GetNotice(user.Id, session.DeviceId);
        var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        var pending = GetAllowed(user, notice.LastId);
        string text;
        List<(ChatMessage Message, User Sender)> shown;
        if (pending.Count > 0)
        {
            // Pochi: uno per giro, così se intanto parte un video gli altri aspettano. Tanti: un riepilogo.
            var single = pending.Count <= MaxSingleMessages;
            shown = single ? pending[..1] : pending;
            text = Compose(shown, "nuovi messaggi da", "new messages from");
            notice = new TvNotice(
                (single ? pending[0] : pending[^1]).Message.Id,
                notice.Repeats > 0 ? notice.RepeatFrom : notice.LastId,
                MaxRepeats,
                now);
        }
        else if (justAvailable && notice.Repeats > 0 && now - notice.ShownAt >= _repeatGap.TotalMilliseconds)
        {
            var unread = GetAllowed(user, notice.RepeatFrom);
            if (unread.Count == 0)
            {
                return;
            }

            shown = unread;
            text = Compose(shown, "messaggi non letti da", "unread messages from");
            notice = notice with { Repeats = notice.Repeats - 1, ShownAt = now };
        }
        else
        {
            return;
        }

        // Tutto in Text: le app basate sull'interfaccia web ignorano Header.
        // Senza TimeoutMs mostrerebbero una finestra da chiudere a mano.
        await sessionManager.SendMessageCommand(
            string.Empty,
            session.Id,
            new MessageCommand { Header = string.Empty, Text = text, TimeoutMs = 6000 },
            cancellationToken).ConfigureAwait(false);
        store.SetNotice(user.Id, session.DeviceId, notice);
        foreach (var bySender in shown.GroupBy(p => p.Message.Sender))
        {
            store.MarkNoticed(user.Id, bySender.Key, bySender.Max(p => p.Message.Id));
        }
    }

    private List<(ChatMessage Message, User Sender)> GetAllowed(User user, long afterId) =>
        store.GetUnread(user.Id, afterId)
            .Select(m => (Message: m, Sender: userManager.GetUserById(m.Sender)))
            .Where(p => p.Sender is not null && IsAllowed(user, p.Sender))
            .Select(p => (p.Message, p.Sender!))
            .ToList();

    private string Compose(List<(ChatMessage Message, User Sender)> messages, string manyItalian, string manyEnglish)
    {
        var italian = configuration.Configuration.UICulture?.StartsWith("it", StringComparison.OrdinalIgnoreCase) == true;
        if (messages is [var (message, sender)])
        {
            return $"{(italian ? "Messaggio da" : "Message from")} {sender.Username}: {Shorten(message.Text)}";
        }

        var names = string.Join(", ", messages.Select(p => p.Sender.Username).Distinct());
        return $"{messages.Count} {(italian ? manyItalian : manyEnglish)} {Shorten(names)}";
    }

    /// <summary>Stesse regole della chat: uno dei due è amministratore e non c'è un blocco.</summary>
    private bool IsAllowed(User user, User sender)
    {
        var userIsAdmin = HasPermission(user, PermissionKind.IsAdministrator);
        var senderIsAdmin = HasPermission(sender, PermissionKind.IsAdministrator);
        return !HasPermission(sender, PermissionKind.IsDisabled)
            && (userIsAdmin || senderIsAdmin)
            && (senderIsAdmin || !store.HasBlocked(user.Id, sender.Id));
    }

    private static bool HasPermission(User user, PermissionKind kind) =>
        user.Permissions.Any(p => p.Kind == kind && p.Value);

    private static string Shorten(string text)
    {
        var line = string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (line.Length <= MaxTextLength)
        {
            return line;
        }

        // Non spezza a metà un'emoji.
        var length = char.IsHighSurrogate(line[MaxTextLength - 1]) ? MaxTextLength - 1 : MaxTextLength;
        return line[..length].TrimEnd() + "…";
    }
}
