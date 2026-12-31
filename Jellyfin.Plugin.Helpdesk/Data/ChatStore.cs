using MediaBrowser.Common.Configuration;
using Microsoft.Data.Sqlite;

namespace Jellyfin.Plugin.Helpdesk.Data;

/// <summary>Archivio SQLite dei messaggi, con notifica delle modifiche per il long polling.</summary>
public sealed class ChatStore : IDisposable
{
    private const string Columns = "id, sender, recipient, text, sent_at, deleted, revision";

    private const string InConversation =
        "((sender = @me AND recipient = @peer) OR (sender = @peer AND recipient = @me))";

    private readonly Lock _lock = new();
    private readonly SqliteConnection _db;
    private TaskCompletionSource _changed = NewSignal();

    public ChatStore(IApplicationPaths paths)
    {
        var folder = Path.Combine(paths.DataPath, "userchat");
        Directory.CreateDirectory(folder);
        _db = new SqliteConnection(new SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(folder, "userchat.db"),
            Pooling = false
        }.ToString());
        _db.Open();
        Execute(
            """
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender TEXT NOT NULL,
                recipient TEXT NULL, -- NULL: messaggi della vecchia stanza comune, non più letti
                text TEXT NOT NULL,
                sent_at INTEGER NOT NULL,
                deleted INTEGER NOT NULL DEFAULT 0,
                revision INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS ix_messages_revision ON messages (revision);
            CREATE INDEX IF NOT EXISTS ix_messages_pair ON messages (recipient, sender, id);
            CREATE TABLE IF NOT EXISTS reads (
                user TEXT NOT NULL,
                conversation TEXT NOT NULL,
                last_id INTEGER NOT NULL,
                PRIMARY KEY (user, conversation)
            );
            CREATE TABLE IF NOT EXISTS blocks (
                user TEXT NOT NULL,
                blocked TEXT NOT NULL,
                PRIMARY KEY (user, blocked)
            );
            CREATE TABLE IF NOT EXISTS notified (
                user TEXT NOT NULL,
                device TEXT NOT NULL,
                last_id INTEGER NOT NULL,
                PRIMARY KEY (user, device)
            );
            CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL);
            INSERT OR IGNORE INTO counter VALUES (1, 0);
            """);

        // Aggiunte nella 1.5: la tabella può esistere già dalla 1.3.
        if (Scalar("SELECT COUNT(*) FROM pragma_table_info('notified') WHERE name = 'repeats'") == 0)
        {
            Execute(
                """
                ALTER TABLE notified ADD COLUMN repeat_from INTEGER NOT NULL DEFAULT 0;
                ALTER TABLE notified ADD COLUMN repeats INTEGER NOT NULL DEFAULT 0;
                ALTER TABLE notified ADD COLUMN shown_at INTEGER NOT NULL DEFAULT 0;
                """);
        }

        // Aggiunte nella 1.6 per le conferme di lettura.
        if (Scalar("SELECT COUNT(*) FROM pragma_table_info('reads') WHERE name = 'revision'") == 0)
        {
            Execute(
                """
                ALTER TABLE reads ADD COLUMN notice_id INTEGER NOT NULL DEFAULT 0;
                ALTER TABLE reads ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
                """);
        }
    }

    /// <summary>Da leggere PRIMA della query: così una modifica arrivata nel mezzo non va persa.</summary>
    public Task Changed => Volatile.Read(ref _changed).Task;

    public long Revision
    {
        get
        {
            lock (_lock)
            {
                return Scalar("SELECT revision FROM counter");
            }
        }
    }

    public ChatMessage Add(Guid sender, Guid recipient, string text)
    {
        ChatMessage message;
        lock (_lock)
        {
            using var transaction = _db.BeginTransaction();
            var revision = NextRevision();
            var sentAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var id = Scalar(
                "INSERT INTO messages (sender, recipient, text, sent_at, revision) VALUES (@s, @r, @t, @at, @rev) RETURNING id",
                ("@s", Key(sender)),
                ("@r", Key(recipient)),
                ("@t", text),
                ("@at", sentAt),
                ("@rev", revision));
            transaction.Commit();
            message = new ChatMessage(id, sender, recipient, text, sentAt, false, revision);
        }

        Signal();
        return message;
    }

    public ChatMessage? Get(long id)
    {
        lock (_lock)
        {
            return Query($"SELECT {Columns} FROM messages WHERE id = @id AND recipient IS NOT NULL", ("@id", id)).FirstOrDefault();
        }
    }

    /// <summary>Elimina il testo e lascia un segnaposto, così anche gli altri client lo rimuovono.</summary>
    public void Delete(long id)
    {
        lock (_lock)
        {
            using var transaction = _db.BeginTransaction();
            Execute(
                "UPDATE messages SET text = '', deleted = 1, revision = @rev WHERE id = @id",
                ("@rev", NextRevision()),
                ("@id", id));
            transaction.Commit();
        }

        Signal();
    }

    /// <summary>Una pagina di messaggi, dal più vecchio al più recente.</summary>
    public List<ChatMessage> GetPage(Guid me, Guid peer, long before, int limit)
    {
        lock (_lock)
        {
            var page = Query(
                $"SELECT {Columns} FROM messages WHERE {InConversation} AND deleted = 0 AND id < @before ORDER BY id DESC LIMIT @limit",
                ("@me", Key(me)),
                ("@peer", Key(peer)),
                ("@before", before),
                ("@limit", limit));
            page.Reverse();
            return page;
        }
    }

    public List<ChatMessage> GetChanges(Guid me, long since, int limit)
    {
        lock (_lock)
        {
            return Query(
                $"SELECT {Columns} FROM messages WHERE revision > @since AND recipient IS NOT NULL AND (recipient = @me OR sender = @me) ORDER BY revision LIMIT @limit",
                ("@since", since),
                ("@me", Key(me)),
                ("@limit", limit));
        }
    }

    public (int Unread, ChatMessage? Last) GetSummary(Guid me, Guid peer)
    {
        lock (_lock)
        {
            var unread = Scalar(
                $"""
                SELECT COUNT(*) FROM messages WHERE {InConversation} AND deleted = 0 AND sender <> @me
                AND id > COALESCE((SELECT last_id FROM reads WHERE user = @me AND conversation = @peer), 0)
                """,
                ("@me", Key(me)),
                ("@peer", Key(peer)));
            var last = Query(
                $"SELECT {Columns} FROM messages WHERE {InConversation} AND deleted = 0 ORDER BY id DESC LIMIT 1",
                ("@me", Key(me)),
                ("@peer", Key(peer))).FirstOrDefault();
            return ((int)unread, last);
        }
    }

    public void MarkRead(Guid me, Guid peer, long lastId)
    {
        Advance("last_id", me, peer, lastId);
    }

    /// <summary>Segna che i messaggi di <paramref name="peer"/> fino a questo sono comparsi in un avviso sulla TV.</summary>
    public void MarkNoticed(Guid me, Guid peer, long lastId)
    {
        Advance("notice_id", me, peer, lastId);
    }

    /// <summary>Fin dove <paramref name="peer"/> ha letto i messaggi di <paramref name="me"/>.</summary>
    public Receipt GetReceipt(Guid me, Guid peer)
    {
        lock (_lock)
        {
            return QueryReceipts(
                "SELECT user, last_id, notice_id FROM reads WHERE conversation = @me AND user = @peer",
                ("@me", Key(me)),
                ("@peer", Key(peer))).FirstOrDefault() ?? new Receipt(peer, 0, 0);
        }
    }

    public List<Receipt> GetReceiptChanges(Guid me, long since)
    {
        lock (_lock)
        {
            return QueryReceipts(
                "SELECT user, last_id, notice_id FROM reads WHERE conversation = @me AND revision > @since",
                ("@me", Key(me)),
                ("@since", since));
        }
    }

    /// <summary>Messaggi ricevuti e non ancora letti, dal più vecchio.</summary>
    public List<ChatMessage> GetUnread(Guid user, long afterId)
    {
        lock (_lock)
        {
            return Query(
                $"""
                SELECT {Columns} FROM messages WHERE recipient = @me AND deleted = 0 AND id > @after
                AND id > COALESCE((SELECT last_id FROM reads WHERE user = @me AND conversation = messages.sender), 0)
                ORDER BY id
                """,
                ("@me", Key(user)),
                ("@after", afterId));
        }
    }

    public TvNotice GetNotice(Guid user, string device)
    {
        lock (_lock)
        {
            using var command = Command(
                "SELECT last_id, repeat_from, repeats, shown_at FROM notified WHERE user = @me AND device = @device",
                [("@me", Key(user)), ("@device", device)]);
            using var reader = command.ExecuteReader();
            return reader.Read()
                ? new TvNotice(reader.GetInt64(0), reader.GetInt64(1), (int)reader.GetInt64(2), reader.GetInt64(3))
                : new TvNotice(0, 0, 0, 0);
        }
    }

    public void SetNotice(Guid user, string device, TvNotice notice)
    {
        lock (_lock)
        {
            Execute(
                """
                INSERT INTO notified (user, device, last_id, repeat_from, repeats, shown_at) VALUES (@me, @device, @id, @from, @repeats, @at)
                ON CONFLICT (user, device) DO UPDATE SET last_id = excluded.last_id, repeat_from = excluded.repeat_from,
                repeats = excluded.repeats, shown_at = excluded.shown_at
                """,
                ("@me", Key(user)),
                ("@device", device),
                ("@id", notice.LastId),
                ("@from", notice.RepeatFrom),
                ("@repeats", notice.Repeats),
                ("@at", notice.ShownAt));
        }
    }

    public void SetBlocked(Guid me, Guid other, bool blocked)
    {
        lock (_lock)
        {
            Execute(
                blocked ? "INSERT OR IGNORE INTO blocks VALUES (@me, @other)" : "DELETE FROM blocks WHERE user = @me AND blocked = @other",
                ("@me", Key(me)),
                ("@other", Key(other)));
        }
    }

    /// <summary>Vero se <paramref name="user"/> ha bloccato <paramref name="other"/>.</summary>
    public bool HasBlocked(Guid user, Guid other)
    {
        lock (_lock)
        {
            return Scalar(
                "SELECT COUNT(*) FROM blocks WHERE user = @user AND blocked = @other",
                ("@user", Key(user)),
                ("@other", Key(other))) > 0;
        }
    }

    public int Prune(DateTimeOffset olderThan)
    {
        lock (_lock)
        {
            return Execute("DELETE FROM messages WHERE sent_at < @t", ("@t", olderThan.ToUnixTimeMilliseconds()));
        }
    }

    public void Dispose() => _db.Dispose();

    private static TaskCompletionSource NewSignal() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    private static string Key(Guid id) => id.ToString("N");

    private void Signal() => Interlocked.Exchange(ref _changed, NewSignal()).TrySetResult();

    /// <summary>Porta avanti (mai indietro) una colonna di "reads" e, se è cambiata, avvisa chi ha scritto.</summary>
    private void Advance(string column, Guid me, Guid peer, long lastId)
    {
        lock (_lock)
        {
            using var transaction = _db.BeginTransaction();
            Execute(
                "INSERT OR IGNORE INTO reads (user, conversation, last_id) VALUES (@me, @conv, 0)",
                ("@me", Key(me)),
                ("@conv", Key(peer)));

            // Il limite evita che un id inventato nasconda per sempre i messaggi futuri.
            var id = Math.Min(lastId, Scalar("SELECT COALESCE(MAX(id), 0) FROM messages"));
            var changed = Execute(
                $"""
                UPDATE reads SET {column} = @id, revision = (SELECT revision + 1 FROM counter)
                WHERE user = @me AND conversation = @conv AND {column} < @id
                """,
                ("@me", Key(me)),
                ("@conv", Key(peer)),
                ("@id", id));
            if (changed == 0)
            {
                return;
            }

            NextRevision();
            transaction.Commit();
        }

        Signal();
    }

    private List<Receipt> QueryReceipts(string sql, params (string Name, object Value)[] parameters)
    {
        using var command = Command(sql, parameters);
        using var reader = command.ExecuteReader();
        var result = new List<Receipt>();
        while (reader.Read())
        {
            result.Add(new Receipt(Guid.Parse(reader.GetString(0)), reader.GetInt64(1), reader.GetInt64(2)));
        }

        return result;
    }

    private long NextRevision() => Scalar("UPDATE counter SET revision = revision + 1 RETURNING revision");

    private SqliteCommand Command(string sql, (string Name, object Value)[] parameters)
    {
        var command = _db.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in parameters)
        {
            command.Parameters.AddWithValue(name, value);
        }

        return command;
    }

    private int Execute(string sql, params (string Name, object Value)[] parameters)
    {
        using var command = Command(sql, parameters);
        return command.ExecuteNonQuery();
    }

    private long Scalar(string sql, params (string Name, object Value)[] parameters)
    {
        using var command = Command(sql, parameters);
        return (long)command.ExecuteScalar()!;
    }

    private List<ChatMessage> Query(string sql, params (string Name, object Value)[] parameters)
    {
        using var command = Command(sql, parameters);
        using var reader = command.ExecuteReader();
        var result = new List<ChatMessage>();
        while (reader.Read())
        {
            result.Add(new ChatMessage(
                reader.GetInt64(0),
                Guid.Parse(reader.GetString(1)),
                Guid.Parse(reader.GetString(2)),
                reader.GetString(3),
                reader.GetInt64(4),
                reader.GetInt64(5) != 0,
                reader.GetInt64(6)));
        }

        return result;
    }
}
