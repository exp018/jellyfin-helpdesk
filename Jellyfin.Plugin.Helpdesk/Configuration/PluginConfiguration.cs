using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Helpdesk.Configuration;

public class PluginConfiguration : BasePluginConfiguration
{
    public int MaxMessageLength { get; set; } = 2000;

    /// <summary>Giorni di conservazione dei messaggi; 0 = per sempre.</summary>
    public int RetentionDays { get; set; }

    /// <summary>Avvisi a schermo sulle app senza la chat, come quelle TV.</summary>
    public bool TvNotifications { get; set; } = true;
}
