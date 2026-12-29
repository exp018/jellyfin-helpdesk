using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>Elimina ogni ora i messaggi oltre il periodo di conservazione.</summary>
public sealed class RetentionService(ChatStore store, ILogger<RetentionService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        try
        {
            do
            {
                Prune();
            }
            while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
        }
        catch (OperationCanceledException)
        {
            // Arresto del server.
        }
    }

    private void Prune()
    {
        var days = Plugin.Settings.RetentionDays;
        if (days <= 0)
        {
            return;
        }

        try
        {
            var count = store.Prune(DateTimeOffset.UtcNow.AddDays(-Math.Min(days, 36500)));
            if (count > 0)
            {
                logger.LogInformation("jellyfin-helpdesk: eliminati {Count} messaggi più vecchi di {Days} giorni", count, days);
            }
        }
        catch (Exception ex)
        {
            // Un errore qui non deve fermare il server.
            logger.LogError(ex, "jellyfin-helpdesk: pulizia dei messaggi non riuscita");
        }
    }
}
