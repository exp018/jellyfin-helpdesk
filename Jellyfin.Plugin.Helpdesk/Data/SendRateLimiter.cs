using System.Collections.Concurrent;

namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>Anti-spam: al massimo 10 messaggi ogni 10 secondi per utente.</summary>
public sealed class SendRateLimiter
{
    private const int MaxMessages = 10;
    private static readonly TimeSpan Window = TimeSpan.FromSeconds(10);
    private readonly ConcurrentDictionary<Guid, Queue<DateTime>> _sent = new();

    public bool TryAcquire(Guid user)
    {
        var queue = _sent.GetOrAdd(user, _ => new Queue<DateTime>());
        lock (queue)
        {
            var now = DateTime.UtcNow;
            while (queue.TryPeek(out var oldest) && now - oldest > Window)
            {
                queue.Dequeue();
            }

            if (queue.Count >= MaxMessages)
            {
                return false;
            }

            queue.Enqueue(now);
            return true;
        }
    }
}
