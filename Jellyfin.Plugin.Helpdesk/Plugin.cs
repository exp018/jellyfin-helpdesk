using Jellyfin.Plugin.Helpdesk.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.Helpdesk;

public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    public static Plugin? Instance { get; private set; }

    public static PluginConfiguration Settings => Instance?.Configuration ?? new PluginConfiguration();

    public override string Name => "jellyfin-helpdesk";

    public override Guid Id => Guid.Parse("886b4511-633d-49d9-867a-25f4c45b9275");

    public override string Description => "Private chat between users and administrators.";

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new PluginPageInfo
        {
            Name = Name,
            EmbeddedResourcePath = "Jellyfin.Plugin.Helpdesk.Configuration.configPage.html"
        }
    ];
}
