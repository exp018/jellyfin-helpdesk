namespace Jellyfin.Plugin.Helpdesk.Api;

/// <param name="Blocked">Bloccato da chi legge. Chi viene bloccato non ne è informato.</param>
public sealed record UserDto(string Id, string Name, bool Online, string? ImageTag, bool IsAdmin, bool Blocked);

/// <param name="Conversation">Id dell'altro utente, dal punto di vista di chi legge.</param>
public sealed record MessageDto(
    long Id,
    string Conversation,
    string SenderId,
    string Text,
    long SentAt,
    bool Deleted,
    long Revision);

public sealed record ConversationDto(string Id, int Unread, MessageDto? Last);

public sealed record StateDto(
    string UserId,
    bool IsAdmin,
    int MaxMessageLength,
    long Revision,
    IReadOnlyList<UserDto> Users,
    IReadOnlyList<ConversationDto> Conversations);

/// <param name="Reset">Il client deve ricaricare tutto (archivio ricreato).</param>
public sealed record UpdatesDto(long Revision, bool Reset, IReadOnlyList<MessageDto> Messages);

public sealed record SendRequest(string? Text);

public sealed record ReadRequest(long LastId);
