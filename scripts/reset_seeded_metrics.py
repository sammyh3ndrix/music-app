import sqlite3
from pathlib import Path
from datetime import datetime

DB_PATH = Path(r"C:\Users\sammy\music-app\musicdb.sqlite3")
BASELINE_NOTE = Path(r"C:\Users\sammy\music-app\CLEAN_BASELINE.md")

# Seeded tracks from prior test seeding work
SEEDED_TITLES = {
    "Test Track",
    "Elephant Vibes",
    "Trunk Funk",
    "Sound Safari",
    "Wild Sounds",
}

conn = sqlite3.connect(DB_PATH)
c = conn.cursor()

# Preview affected rows
c.execute("SELECT id, title, artist, play_count, like_count FROM uploads ORDER BY id")
rows = c.fetchall()
seeded = [r for r in rows if (r[1] or "") in SEEDED_TITLES]
non_seeded = [r for r in rows if (r[1] or "") not in SEEDED_TITLES]

print("Seeded rows to reset:")
for r in seeded:
    print(f"  id={r[0]} title={r[1]!r} artist={r[2]!r} plays={r[3]} likes={r[4]}")

# Reset only seeded rows
c.execute(
    "UPDATE uploads SET play_count=0, like_count=0 WHERE title IN ({})".format(
        ",".join(["?"] * len(SEEDED_TITLES))
    ),
    list(SEEDED_TITLES),
)
updated = c.rowcount
conn.commit()

# Verify
c.execute("SELECT id, title, artist, play_count, like_count FROM uploads ORDER BY id")
rows_after = c.fetchall()
print("\nAfter reset:")
for r in rows_after:
    print(f"  id={r[0]} title={r[1]!r} artist={r[2]!r} plays={r[3]} likes={r[4]}")

conn.close()

now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
BASELINE_NOTE.write_text(
    "# Clean Test Baseline\n\n"
    f"Initialized: {now}\n\n"
    "- Reset seeded track metrics (play_count, like_count) to 0 for:\n"
    "  - Test Track\n"
    "  - Elephant Vibes\n"
    "  - Trunk Funk\n"
    "  - Sound Safari\n"
    "  - Wild Sounds\n"
    "- Kept non-seeded uploads intact (including real user uploads).\n"
    "- New stream counts should now represent post-baseline activity only.\n"
)

print(f"\nUpdated rows: {updated}")
print(f"Baseline note written: {BASELINE_NOTE}")
