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

    // Dopo un riavvio dà tempo alle pagine web di farsi riconoscere da ChatClients.
    private static readonly TimeSpan _startDelay = TimeSpan.FromSeconds(60);

    // Più lungo della durata di un avviso (3,5 s), così non si accavallano.
    private static readonly TimeSpan _interval = TimeSpan.FromSeconds(4);

    // Evita di comparire tra un episodio e il successivo o mentre l'app si sta aprendo.
    private static readonly TimeSpan _idleTime = TimeSpan.FromSeconds(10);

    private Dictionary<string, DateTime> _idleSince = [];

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
            _idleSince = [];
            return;
        }

        var now = DateTime.UtcNow;
        var idle = sessionManager.Sessions.Where(CanNotify).ToList();
        _idleSince = idle.DistinctBy(s => s.Id).ToDictionary(s => s.Id, s => _idleSince.GetValueOrDefault(s.Id, now));

        foreach (var session in idle)
        {
            if (now - _idleSince[session.Id] < _idleTime)
            {
                continue;
            }

            try
            {
                await Notify(session, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Es. connessione caduta: si riprova dopo una nuova attesa.
                _idleSince[session.Id] = now;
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

    private async Task Notify(SessionInfo session, CancellationToken cancellationToken)
    {
        if (userManager.GetUserById(session.UserId) is not { } user)
        {
            return;
        }

        var pending = store.GetUnnotified(user.Id, session.DeviceId)
            .Select(m => (Message: m, Sender: userManager.GetUserById(m.Sender)))
            .Where(p => p.Sender is not null && IsAllowed(user, p.Sender))
            .ToList();
        if (pending.Count == 0)
        {
            return;
        }

        var italian = configuration.Configuration.UICulture?.StartsWith("it", StringComparison.OrdinalIgnoreCase) == true;
        string text;
        long lastId;
        if (pending.Count <= MaxSingleMessages)
        {
            // Uno per giro: se intanto parte un video, gli altri aspettano.
            var (message, sender) = pending[0];
            text = $"{(italian ? "Messaggio da" : "Message from")} {sender!.Username}: {Shorten(message.Text)}";
            lastId = message.Id;
        }
        else
        {
            var names = string.Join(", ", pending.Select(p => p.Sender!.Username).Distinct());
            text = $"{pending.Count} {(italian ? "nuovi messaggi da" : "new messages from")} {Shorten(names)}";
            lastId = pending[^1].Message.Id;
        }

        // Tutto in Text: le app basate sull'interfaccia web ignorano Header.
        // Senza TimeoutMs mostrerebbero una finestra da chiudere a mano.
        await sessionManager.SendMessageCommand(
            string.Empty,
            session.Id,
            new MessageCommand { Header = string.Empty, Text = text, TimeoutMs = 6000 },
            cancellationToken).ConfigureAwait(false);
        store.SetNotified(user.Id, session.DeviceId, lastId);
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
