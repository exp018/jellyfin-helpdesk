using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Net.Http.Headers;

namespace Jellyfin.Plugin.Helpdesk.Web;

/// <summary>
/// Aggiunge lo script della chat alla pagina web mentre viene servita.
/// I file di jellyfin-web su disco non vengono toccati, quindi sopravvive agli aggiornamenti.
/// </summary>
public sealed class ClientInjectionFilter : IStartupFilter
{
    // Percorso relativo a /web/: funziona anche con un Base URL o dietro un reverse proxy.
    private static readonly string _tag =
        $"<script defer src=\"../Helpdesk/client.js?v={typeof(Plugin).Assembly.ManifestModule.ModuleVersionId:N}\"></script>";

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use(InjectAsync);
        next(app);
    };

    private static bool IsIndex(HttpRequest request) =>
        HttpMethods.IsGet(request.Method)
        && request.Path.Value is { } path
        && (path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase));

    private static async Task InjectAsync(HttpContext context, RequestDelegate next)
    {
        if (!IsIndex(context.Request))
        {
            await next(context).ConfigureAwait(false);
            return;
        }

        // Serve la pagina intera e non compressa, altrimenti non è modificabile.
        var headers = context.Request.Headers;
        headers.Remove(HeaderNames.AcceptEncoding);
        headers.Remove(HeaderNames.IfNoneMatch);
        headers.Remove(HeaderNames.IfModifiedSince);
        headers.Remove(HeaderNames.Range);

        var response = context.Response;
        var original = response.Body;
        using var buffer = new MemoryStream();
        response.Body = buffer;
        try
        {
            await next(context).ConfigureAwait(false);
        }
        finally
        {
            response.Body = original;
        }

        var body = buffer.ToArray();
        if (response.StatusCode == StatusCodes.Status200OK
            && response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) == true)
        {
            var html = Encoding.UTF8.GetString(body);
            var head = html.IndexOf("<head>", StringComparison.OrdinalIgnoreCase);
            if (head >= 0)
            {
                body = Encoding.UTF8.GetBytes(html.Insert(head + "<head>".Length, _tag));
                response.Headers.Remove(HeaderNames.ETag);
                response.Headers.Remove(HeaderNames.LastModified);
                response.Headers.CacheControl = "no-cache";
                response.ContentLength = body.Length;
            }
        }

        if (body.Length > 0)
        {
            await original.WriteAsync(body, context.RequestAborted).ConfigureAwait(false);
        }
    }
}
