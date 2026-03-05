import sqlite3
conn = sqlite3.connect(r'C:\Users\sammy\music-app\musicdb.sqlite3')
rows = conn.execute(
    "SELECT id, title, artist, preview_url FROM tracks WHERE preview_url IS NOT NULL AND length(preview_url) > 5 LIMIT 5"
).fetchall()
for r in rows:
    print(f"ID={r[0]} | {r[1]} by {r[2]} | has_preview=True")
if not rows:
    print("No tracks with preview URLs")
