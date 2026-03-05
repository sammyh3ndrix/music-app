import os
os.chdir(r'C:\Users\sammy\music-app')
from dotenv import load_dotenv
load_dotenv()

import numpy as np
import soundfile as sf

sr = 22050
duration = 10
t = np.linspace(0, duration, int(sr * duration), endpoint=False)
kick = np.zeros_like(t)
for i in range(int(duration / (60/130))):
    start = int(i * (60/130) * sr)
    end = min(start + int(0.05 * sr), len(t))
    kick[start:end] = 0.8 * np.sin(2 * np.pi * 55 * t[start:end]) * np.exp(-10 * (t[start:end] - t[start]))
melody = 0.3 * np.sin(2 * np.pi * 440 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.5 * t))
audio = (kick + melody)
audio = audio / np.max(np.abs(audio)) * 0.9
os.makedirs('uploads', exist_ok=True)
sf.write('uploads/test.wav', audio, sr)

from app.database import SessionLocal
from app.models import Upload
from app.routes.uploads import _run_analysis

db = SessionLocal()
upload = Upload(user_id=1, filename='test.wav', original_name='test.wav',
    file_path='uploads/test.wav', file_size=os.path.getsize('uploads/test.wav'),
    mime_type='audio/wav', title='Test', artist='Test', status='pending')
db.add(upload)
db.commit()
db.refresh(upload)

features = _run_analysis(upload, db)

print(f"BPM: {features['bpm']}")
print(f"Key: {features['key']} {features['mode']} (conf: {features['key_confidence']})")
print(f"Energy: {features['energy']} | Loudness: {features['loudness_db']}dB")
print(f"Onset density: {features['onset_density']}/sec")
print(f"Tempo stability: {features['tempo_stability']}")
print(f"H/P ratio: {features['harmonic_percussive_ratio']} | Perc heavy: {features['is_percussion_heavy']}")
print(f"Vocal presence: {features['vocal_presence']} | Has vocals: {features['has_vocals_likely']}")
print(f"Freq profile: {features['freq_profile']}")
print(f"Sections: {features['num_sections']}")
print(f"Valence: {features['valence']} | Arousal: {features['arousal']}")
print(f"Mood: {upload.mood} | Sentiment: {upload.sentiment}")
print(f"808: {upload.has_808}")
print(f"Total features: {len(features)} keys")
db.close()
