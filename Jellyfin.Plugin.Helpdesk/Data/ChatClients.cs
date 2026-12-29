using System.Collections.Concurrent;

namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>Dispositivi con la chat web attiva: hanno già le notifiche proprie.</summary>
public sealed class ChatClients
{
    // I browser rallentano le schede nascoste fino a un controllo al minuto.
    private static readonly TimeSpan _window = TimeSpan.FromMinutes(2);

    private readonly ConcurrentDictionary<string, DateTime> _seen = new();

    public void Touch(string? deviceId)
    {
        if (!string.IsNullOrEmpty(deviceId))
        {
            _seen[deviceId] = DateTime.UtcNow;
        }
    }

    public bool IsActive(string deviceId) =>
        _seen.TryGetValue(deviceId, out var last) && DateTime.UtcNow - last < _window;
}
