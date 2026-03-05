# Labs Scoring Formulas v1
## Built on available data only (Spotify + YouTube + Deezer + Genius + User behavior)

---

## 1. Sound DNA (Taste Genome)

**Data used:** Spotify audio features + user listening history

### Per-track vector (7 dimensions)
```
track_vector = [
  energy,          # 0-1 from Spotify
  valence,         # 0-1 from Spotify
  danceability,    # 0-1 from Spotify
  tempo_norm,      # tempo / 200 (normalize to 0-1)
  acousticness,    # 0-1 from Spotify
  speechiness,     # 0-1 from Spotify
  instrumentalness # 0-1 from Spotify
]
```

### User taste vector (weighted average of their tracks)
```
user_vector = Σ (track_vector[i] × listen_weight[i]) / Σ listen_weight[i]

where listen_weight = (play_count × 0.4) + (liked × 0.3) + (recency_decay × 0.3)
recency_decay = exp(-days_since_listen / 30)
```

### Genre distribution (top genres from their artists)
```
genre_weights = {}
for each listened artist:
    for each genre in artist.genres:
        genre_weights[genre] += listen_weight × (1 / len(artist.genres))

normalize so sum = 1.0
```

### Taste similarity between user and a song
```
similarity = cosine(user_vector, track_vector)
# Range: -1 to 1, practically 0 to 1
```

### Output
- Radar chart of 7 audio dimensions
- Top 5 genre weights as horizontal bars
- "Your sound leans: [label]" based on dominant dimensions

---

## 2. Breakout Detector

**Data used:** Spotify popularity + YouTube views + Deezer popularity

### Step 1: Collect snapshots (daily/weekly cron)
```
Store per artist per snapshot:
  spotify_popularity    # 0-100
  spotify_followers     # int
  youtube_total_views   # sum of top 10 video views
  deezer_fans           # int (from Deezer artist endpoint)
```

### Step 2: Velocity (7-day change)
```
sp_velocity = (spotify_popularity_today - spotify_popularity_7d_ago) / max(spotify_popularity_7d_ago, 1)
yt_velocity = (youtube_views_today - youtube_views_7d_ago) / max(youtube_views_7d_ago, 1)
dz_velocity = (deezer_fans_today - deezer_fans_7d_ago) / max(deezer_fans_7d_ago, 1)
```

### Step 3: Cross-platform agreement
```
velocities = [sp_velocity, yt_velocity, dz_velocity]
positive_count = count(v > 0.02 for v in velocities)
agreement = positive_count / len(velocities)  # 0, 0.33, 0.67, 1.0
```

### Step 4: Size penalty (favor smaller artists breaking out)
```
size_bonus = 1.0 - (spotify_popularity / 100) × 0.6
# Artist at pop=20 gets 0.88 bonus
# Artist at pop=80 gets 0.52 bonus
```

### Step 5: Breakout Score
```
BreakoutScore = (
    sp_velocity × 0.40
  + yt_velocity × 0.30
  + dz_velocity × 0.15
  + agreement   × 0.15
) × size_bonus × 100

# Clamp to 0-100
```

### Step 6: Confidence
```
data_points = count of non-null velocities
confidence = data_points / 3  # 0.33, 0.67, or 1.0
```

### Output
- Ranked list sorted by BreakoutScore DESC
- Show velocity arrows per platform
- Badge: "Rising on 3/3 platforms" or "Spotify spike"
- Confidence indicator

---

## 3. Signal Feed

**Data used:** Spotify popularity delta + YouTube view velocity + Deezer chart position

### Per-track signal score
```
sp_pop = track.popularity  # 0-100
sp_delta = sp_pop - sp_pop_7d_ago  # can be negative

yt_views = youtube_search(track_name + artist).top_result.view_count
yt_velocity = (yt_views - yt_views_7d_ago) / max(yt_views_7d_ago, 1)

# Log-scaled base volume (prevents mega-hits from dominating)
volume_base = log10(max(yt_views, 1)) / 9  # normalize roughly 0-1

# Momentum component
momentum = (sp_delta / 10) × 0.5 + yt_velocity × 0.5

SignalScore = (volume_base × 0.3) + (momentum × 0.5) + (sp_pop / 100 × 0.2)
SignalScore = clamp(SignalScore × 100, 0, 100)
```

### Platform badges
```
platforms = []
if sp_delta > 3: platforms.append("spotify")
if yt_velocity > 0.05: platforms.append("youtube")
if deezer_chart_position exists: platforms.append("deezer")

heat_score = len(platforms)  # 1-3
```

### Output
- Track cards with platform dots
- Sort by SignalScore DESC
- Filter by platform
- "Blowing Up Right Now" header

---

## 4. Bridge Map

**Data used:** Spotify related artists + shared genres + user co-listening

### Artist genre vector
```
artist_genres = set(artist.genres)  # from Spotify
genre_vector = one-hot or TF-IDF over all known genres
```

### Scene assignment (cluster genres into scenes)
```
scenes = {
  "rage_rap": ["rage rap", "plugg", "experimental hip hop"],
  "underground_trap": ["underground hip hop", "trap", "dark trap"],
  "melodic_rap": ["melodic rap", "pop rap", "hip pop"],
  "rnb": ["r&b", "alternative r&b", "neo soul"],
  # ... define 15-20 scenes
}

artist_scenes = [scene for scene, genres in scenes.items()
                 if any(g in artist.genres for g in genres)]
```

### Bridge detection
```
for each artist:
    if len(artist_scenes) >= 2:
        # This artist spans multiple scenes
        scene_pairs = all pairs of artist_scenes
        for (scene_a, scene_b) in scene_pairs:
            bridge_strength = artist.popularity / 100

BridgeScore = bridge_strength × genre_distance(scene_a, scene_b)

# genre_distance = 1 - jaccard_similarity of genre sets between scenes
```

### Enrichment from related artists
```
related = spotify.artist_related(artist_id)
related_scenes = set()
for r in related:
    related_scenes.update(get_scenes(r))

if related_scenes != artist_scenes:
    # Artist's fans also listen to different scenes
    cross_scene_reach = len(related_scenes - set(artist_scenes))
    BridgeScore += cross_scene_reach × 0.1
```

### Output
- Network visualization (nodes = artists, edges = bridge connections)
- "Bridges [Scene A] ↔ [Scene B]" label
- Sorted by BridgeScore

---

## 5. Contrast Engine

**Data used:** Spotify related artists + genre vectors + user listening

### Find contrasting pairs from user's own library
```
user_artists = unique artists from user listening history

for each pair (artist_a, artist_b) in user_artists:
    genre_diff = 1 - jaccard(artist_a.genres, artist_b.genres)
    
    # Co-listen signal (user listens to both)
    co_listen = min(listen_count_a, listen_count_b) / max(listen_count_a, listen_count_b)
    
    ContrastScore = genre_diff × co_listen
    
    # Only surface if both are significant
    if co_listen > 0.2 and genre_diff > 0.6:
        add to contrast pairs
```

### Broader pairs from Spotify related graph
```
for each artist_a in user_artists:
    related = spotify.artist_related(artist_a.id)
    for artist_b in related:
        genre_diff = 1 - jaccard(artist_a.genres, artist_b.genres)
        pop_similarity = 1 - abs(artist_a.popularity - artist_b.popularity) / 100
        
        if genre_diff > 0.5:
            ContrastScore = genre_diff × 0.6 + pop_similarity × 0.4
```

### Output
- Card pairs: "You listen to [A] AND [B]?"
- Genre tags for each
- Contrast percentage

---

## 6. Opportunity Gaps

**Data used:** Spotify popularity + YouTube views + Deezer fans

### Per-artist platform scores (normalized 0-100)
```
sp_score = spotify_popularity  # already 0-100

yt_score = min(100, log10(max(youtube_total_views, 1)) / 9 × 100)
# 1M views ≈ 67, 100M views ≈ 89, 1B ≈ 100

dz_score = min(100, log10(max(deezer_fans, 1)) / 7 × 100)
# 10K fans ≈ 57, 1M fans ≈ 86
```

### Gap calculation
```
scores = [sp_score, yt_score, dz_score]
available_scores = [s for s in scores if s is not None]

if len(available_scores) >= 2:
    GapScore = max(available_scores) - min(available_scores)
    strong_platform = platform of max
    weak_platform = platform of min
```

### Minimum floor (avoid noise from tiny artists)
```
if max(available_scores) < 20:
    skip  # too small to have meaningful gap

confidence = len(available_scores) / 3
```

### Output
- Bar chart per platform per artist
- "Strong on [Spotify], sleeping on [YouTube]"
- GapScore as headline number
- Filter: gap > 30 to surface meaningful ones

---

## 7. Emerging Nodes

**Data used:** Spotify popularity + user save/like rate + playlist add rate (your app's playlists)

### From Spotify signals
```
low_pop = artist.popularity < 40  # must be "emerging"
recent_release = has album/single in last 90 days

sp_momentum = popularity_today - popularity_30d_ago
```

### From your app's internal signals
```
app_saves = count of users who liked/saved this artist's tracks (last 30d)
app_plays = count of plays of this artist in your app (last 30d)
app_playlist_adds = count of times added to user playlists (last 30d)

internal_heat = (
    app_saves × 0.4
  + app_plays × 0.3  
  + app_playlist_adds × 0.3
)
# Normalize by dividing by max across all artists
```

### Emerging Node Score
```
if not low_pop:
    skip  # only emerging artists qualify

NodeScore = (
    sp_momentum / 10 × 0.35
  + internal_heat    × 0.35
  + (1 if recent_release else 0) × 0.15
  + youtube_velocity × 0.15
) × 100

# Clamp 0-100
```

### Output
- "Rising before they chart" header
- Artist cards with node score
- Spark line of popularity over 30d
- "X users in your community discovered them"

---

## 8. Scene Drift

**Data used:** User listening history over time + genre vectors

### Monthly genre snapshots
```
for each month in user history:
    month_tracks = tracks listened that month
    month_artists = unique artists
    
    genre_distribution = {}
    for artist in month_artists:
        for genre in artist.genres:
            genre_distribution[genre] += play_weight
    
    normalize to sum = 1.0
    store as genre_vector[month]
```

### Drift calculation
```
# Compare current month vs N months ago
drift_1m = cosine_distance(genre_vector[now], genre_vector[now - 1])
drift_3m = cosine_distance(genre_vector[now], genre_vector[now - 3])
drift_6m = cosine_distance(genre_vector[now], genre_vector[now - 6])

DriftScore = drift_6m × 100  # 0 = identical taste, 100 = completely different
```

### Genre movement labels
```
growing_genres = genres where weight increased > 0.05 over 3 months
fading_genres = genres where weight decreased > 0.05 over 3 months

label = f"Moving toward {growing_genres[0]}, away from {fading_genres[0]}"
```

### Output
- Timeline chart: stacked area of genre weights per month
- DriftScore headline
- "Your taste shifted X% in 6 months"
- Growing/fading genre badges

---

## 9. Music Constellation

**Data used:** Spotify related artists + user listening + genre clusters

### Build graph
```
nodes = user's top 30 artists (by listen weight)

for each artist_a in nodes:
    related = spotify.artist_related(artist_a.id)
    for artist_b in related:
        if artist_b in nodes:
            # Connection within user's universe
            shared_genres = jaccard(artist_a.genres, artist_b.genres)
            co_listen = both_listened_weight(artist_a, artist_b)
            
            edge_weight = (
                shared_genres × 0.4
              + co_listen × 0.4
              + (1 if artist_b in related else 0) × 0.2
            )
            
            add_edge(artist_a, artist_b, weight=edge_weight)
```

### Node sizing
```
node_size = log(user_play_count_for_artist + 1) × 10
node_color = dominant_genre_color
```

### Cluster detection
```
# Simple: group by dominant genre
# Advanced: Louvain community detection on the graph
clusters = community_detect(graph)
```

### Output
- Force-directed graph visualization (D3 or vis.js)
- Nodes = artists (sized by listen weight)
- Edges = connections (thickness by edge_weight)
- Color = genre cluster
- Click node → open artist profile

---

## 10. Sample Origins

**Data used:** Genius annotations + WhoSampled (scrape) + user search

### Lookup chain
```
1. Search Genius for track
2. Extract "contains samples of" from annotations
3. If WhoSampled available, get full sample tree
4. Build directed graph:
   
   track_a --sampled--> track_b --sampled--> track_c
   track_a --interpolates--> track_d
   track_a --covered_by--> track_e
```

### Lineage depth
```
depth = max path length from any root to this track
heritage_score = depth × 0.5 + sample_count × 0.3 + cover_count × 0.2
```

### Output
- Tree/graph visualization
- "This track samples X songs, sampled by Y songs"
- Click any node to analyze that track
- Heritage score badge

---

## Data Collection Schedule

| Source | Method | Frequency |
|--------|--------|-----------|
| Spotify popularity/followers | API poll top artists | Daily cron |
| YouTube views | Search API | Daily cron |
| Deezer fans | Artist endpoint | Weekly cron |
| User listens/likes/saves | Internal DB | Real-time |
| Genius samples | API on analyze | On-demand + cache |
| Genre vectors | Computed from Spotify | On user action |

## Confidence Levels

| Confidence | Meaning | Display |
|------------|---------|---------|
| 1.0 | All 3 platforms reporting | Full confidence badge |
| 0.67 | 2 of 3 platforms | "Limited data" note |
| 0.33 | 1 platform only | "Estimated" label |
| 0.0 | No external data | Don't show score |
