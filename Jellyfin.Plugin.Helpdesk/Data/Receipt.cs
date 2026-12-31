namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>Fin dove una persona ha visto i messaggi ricevuti da un'altra.</summary>
/// <param name="Reader">Chi legge.</param>
/// <param name="ReadId">Ultimo messaggio letto nella chat.</param>
/// <param name="NoticeId">Ultimo messaggio comparso in un avviso sulla TV.</param>
public sealed record Receipt(Guid Reader, long ReadId, long NoticeId);
