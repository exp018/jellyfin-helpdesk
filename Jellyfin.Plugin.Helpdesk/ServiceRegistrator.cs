using Jellyfin.Plugin.Helpdesk.Data;
using Jellyfin.Plugin.Helpdesk.Web;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Helpdesk;

public class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddSingleton<ChatStore>();
        serviceCollection.AddSingleton<SendRateLimiter>();
        serviceCollection.AddSingleton<ChatClients>();
        serviceCollection.AddHostedService<RetentionService>();
        serviceCollection.AddHostedService<TvNotificationService>();
        serviceCollection.AddSingleton<IStartupFilter, ClientInjectionFilter>();
    }
}
