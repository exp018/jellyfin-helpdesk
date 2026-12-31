using System.Security.Claims;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using Jellyfin.Plugin.Helpdesk.Data;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Session;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Hosting;

namespace Jellyfin.Plugin.Helpdesk.Api;

[ApiController]
[Authorize]
[Route("Helpdesk")]
[Produces("application/json")]
public class HelpdeskController(
    ChatStore store,
    SendRateLimiter rateLimiter,
    ChatClients chatClients,
    IUserManager userManager,
    ISessionManager sessionManager,
    IHostApplicationLifetime lifetime) : ControllerBase
{
    private const int ChangesPerBatch = 200;
    private static readonly TimeSpan _onlineWindow = TimeSpan.FromMinutes(2);

    // Guid.Empty per le chiavi API, che non rappresentano un utente.
    private Guid Me => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    private string? DeviceId => User.FindFirstValue("Jellyfin-DeviceId");

    private bool IsAdmin => User.IsInRole("Administrator");

    [HttpGet("client.js")]
    [AllowAnonymous]
    [Produces("text/javascript")]
    public ActionResult GetClient()
    {
        Response.Headers.CacheControl = "public, max-age=86400";
        var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Helpdesk.Web.client.js");
        return stream is null ? NotFound() : File(stream, "text/javascript; charset=utf-8");
    }

    /// <param name="tv">True dall'interfaccia web in modalità TV: lì la chat è nascosta e gli avvisi a schermo servono comunque.</param>
    [HttpGet("State")]
    public ActionResult<StateDto> GetState([FromQuery] bool tv = false)
    {
        var me = Me;
        if (me == Guid.Empty)
        {
            return Forbid();
        }

        if (!tv)
        {
            chatClients.Touch(DeviceId);
        }

        // La revisione va letta per prima: al peggio il client riceve due volte un messaggio.
        var revision = store.Revision;
        var since = DateTime.UtcNow - _onlineWindow;
        var online = sessionManager.Sessions
            .Where(s => s.LastActivityDate >= since)
            .Select(s => s.UserId)
            .ToHashSet();
        var users = userManager.GetUsers()
            .Where(u => u.Id == me || (!IsDisabled(u) && CanTalk(u)))
            .OrderBy(u => u.Username, StringComparer.CurrentCultureIgnoreCase)
            .ToList();
        var blocked = users.Where(u => IsBlocked(me, IsAdmin, u)).Select(u => u.Id).ToHashSet();

        var conversations = users
            .Where(u => u.Id != me && !blocked.Contains(u.Id))
            .Select(u => Summary(me, u.Id))
            .ToList();

        return new StateDto(
            me.ToString("N"),
            IsAdmin,
            Plugin.Settings.MaxMessageLength,
            revision,
            users.ConvertAll(u => new UserDto(
                u.Id.ToString("N"),
                u.Username,
                online.Contains(u.Id),
                u.ProfileImage?.LastModified.Ticks.ToString("x", System.Globalization.CultureInfo.InvariantCulture),
                HasPermission(u, PermissionKind.IsAdministrator),
                blocked.Contains(u.Id))),
            conversations);
    }

    [HttpGet("Messages/{conversation}")]
    public ActionResult<IReadOnlyList<MessageDto>> GetMessages(
        string conversation,
        [FromQuery] long before = long.MaxValue,
        [FromQuery] int limit = 50)
    {
        if (Resolve(conversation, out var me, out var peer) is { } error)
        {
            return error;
        }

        return store.GetPage(me, peer, before, Math.Clamp(limit, 1, 100)).ConvertAll(m => ToDto(m, me));
    }

    [HttpPost("Messages/{conversation}")]
    public ActionResult<MessageDto> Send(string conversation, [FromBody] SendRequest request)
    {
        if (Resolve(conversation, out var me, out var peer) is { } error)
        {
            return error;
        }

        var other = userManager.GetUserById(peer)!;
        if (IsBlocked(me, IsAdmin, other) || (!IsAdmin && store.HasBlocked(peer, me)))
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        var text = request.Text?.Trim() ?? string.Empty;
        if (text.Length == 0 || text.Length > Plugin.Settings.MaxMessageLength)
        {
            return BadRequest();
        }

        if (!rateLimiter.TryAcquire(me))
        {
            return StatusCode(StatusCodes.Status429TooManyRequests);
        }

        return ToDto(store.Add(me, peer, text), me);
    }

    /// <summary>Ognuno elimina solo i propri messaggi.</summary>
    [HttpDelete("Messages/{id:long}")]
    public ActionResult Delete(long id)
    {
        var me = Me;
        var message = store.Get(id);
        if (message is null || me == Guid.Empty || (message.Sender != me && message.Recipient != me))
        {
            return NotFound();
        }

        if (message.Sender != me)
        {
            return Forbid();
        }

        if (!message.Deleted)
        {
            store.Delete(id);
        }

        return NoContent();
    }

    [HttpPost("Read/{conversation}")]
    public ActionResult MarkRead(string conversation, [FromBody] ReadRequest request)
    {
        if (Resolve(conversation, out var me, out var peer) is { } error)
        {
            return error;
        }

        store.MarkRead(me, peer, request.LastId);
        return NoContent();
    }

    /// <summary>Un amministratore blocca un utente: i due non possono più scriversi.</summary>
    [HttpPut("Blocks/{userId:guid}")]
    public ActionResult Block(Guid userId)
    {
        var me = Me;
        if (me == Guid.Empty || !IsAdmin)
        {
            return Forbid();
        }

        if (userId == Guid.Empty || userManager.GetUserById(userId) is not { } user)
        {
            return NotFound();
        }

        if (HasPermission(user, PermissionKind.IsAdministrator))
        {
            return Forbid();
        }

        store.SetBlocked(me, userId, true);
        return NoContent();
    }

    [HttpDelete("Blocks/{userId:guid}")]
    public ActionResult Unblock(Guid userId)
    {
        var me = Me;
        if (me == Guid.Empty)
        {
            return Forbid();
        }

        store.SetBlocked(me, userId, false);
        return NoContent();
    }

    /// <summary>Long polling: risponde appena c'è una novità, o vuoto dopo <paramref name="wait"/> secondi.</summary>
    [HttpGet("Updates")]
    public async Task<ActionResult<UpdatesDto>> GetUpdates([FromQuery] long since, [FromQuery] int wait = 25, [FromQuery] bool tv = false)
    {
        var me = Me;
        if (me == Guid.Empty)
        {
            return Forbid();
        }

        if (!tv)
        {
            chatClients.Touch(DeviceId);
        }

        using var stop = CancellationTokenSource.CreateLinkedTokenSource(
            HttpContext.RequestAborted,
            lifetime.ApplicationStopping);
        stop.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(wait, 0, 50)));

        while (true)
        {
            var changed = store.Changed;
            var revision = store.Revision;
            if (since > revision)
            {
                return new UpdatesDto(revision, true, [], []);
            }

            var changes = store.GetChanges(me, since, ChangesPerBatch);
            var next = changes.Count == ChangesPerBatch ? changes[^1].Revision : Math.Max(revision, changes.LastOrDefault()?.Revision ?? 0);
            var visible = changes
                .Where(m => IsAdmin || IsAdminId(m.Sender == me ? m.Recipient : m.Sender))
                .Select(m => ToDto(m, me))
                .ToList();
            var receipts = store.GetReceiptChanges(me, since)
                .Where(r => IsAdmin || IsAdminId(r.Reader))
                .Select(r => new ReceiptDto(r.Reader.ToString("N"), r.ReadId, r.NoticeId))
                .ToList();
            if (visible.Count > 0 || receipts.Count > 0 || changes.Count == ChangesPerBatch)
            {
                return new UpdatesDto(next, false, visible, receipts);
            }

            since = next;
            try
            {
                await changed.WaitAsync(stop.Token).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                return new UpdatesDto(since, false, [], []);
            }
        }
    }

    private static bool HasPermission(User user, PermissionKind kind) =>
        user.Permissions.Any(p => p.Kind == kind && p.Value);

    private static bool IsDisabled(User user) => HasPermission(user, PermissionKind.IsDisabled);

    private static MessageDto ToDto(ChatMessage m, Guid me) => new(
        m.Id,
        (m.Sender == me ? m.Recipient : m.Sender).ToString("N"),
        m.Sender.ToString("N"),
        m.Text,
        m.SentAt,
        m.Deleted,
        m.Revision);

    /// <summary>La regola della chat: almeno uno dei due deve essere amministratore.</summary>
    private bool CanTalk(User other) => IsAdmin || HasPermission(other, PermissionKind.IsAdministrator);

    private bool IsAdminId(Guid id) =>
        userManager.GetUserById(id) is { } user && HasPermission(user, PermissionKind.IsAdministrator);

    /// <summary>Il blocco vale solo da un amministratore verso un utente, anche se i ruoli cambiano dopo.</summary>
    private bool IsBlocked(Guid blocker, bool blockerIsAdmin, User other) =>
        blockerIsAdmin && !HasPermission(other, PermissionKind.IsAdministrator) && store.HasBlocked(blocker, other.Id);

    private ConversationDto Summary(Guid me, Guid peer)
    {
        var (unread, last) = store.GetSummary(me, peer);
        var receipt = store.GetReceipt(me, peer);
        return new ConversationDto(peer.ToString("N"), unread, last is null ? null : ToDto(last, me), receipt.ReadId, receipt.NoticeId);
    }

    /// <summary>Verifica l'accesso alla conversazione; restituisce l'errore da inviare, o null se è valida.</summary>
    private ActionResult? Resolve(string conversation, out Guid me, out Guid peer)
    {
        me = Me;
        peer = Guid.Empty;
        if (me == Guid.Empty)
        {
            return Forbid();
        }

        if (!Guid.TryParse(conversation, out var id) || id == me || id == Guid.Empty
            || userManager.GetUserById(id) is not { } user || IsDisabled(user) || !CanTalk(user))
        {
            return NotFound();
        }

        peer = id;
        return null;
    }
}
