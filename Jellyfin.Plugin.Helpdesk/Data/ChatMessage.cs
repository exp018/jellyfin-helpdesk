namespace Jellyfin.Plugin.Helpdesk.Data;

/// <param name="Revision">Cresce a ogni invio o eliminazione, su tutta la chat.</param>
public sealed record ChatMessage(
    long Id,
    Guid Sender,
    Guid Recipient,
    string Text,
    long SentAt,
    bool Deleted,
    long Revision);
