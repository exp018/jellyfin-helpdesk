namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>Cosa ha già mostrato una TV a un utente.</summary>
/// <param name="LastId">Ultimo messaggio mostrato.</param>
/// <param name="RepeatFrom">I messaggi dopo questo, se ancora non letti, vanno ricordati.</param>
/// <param name="Repeats">Quanti promemoria restano.</param>
/// <param name="ShownAt">Ultimo avviso (unix, millisecondi).</param>
public sealed record TvNotice(long LastId, long RepeatFrom, int Repeats, long ShownAt);
