import re
import ast

path = r'C:\Users\sammy\music-app\app\routes\ask_music.py'

with open(path, 'r', encoding='utf-8', errors='replace') as f:
    content = f.read()

# Fix all "icon" fields with broken dash sequences
content = re.sub(r'"icon":\s*"[*\-\s]+"', '"icon": ">"', content)
# Fix the specific "--"- pattern (unbalanced quotes)
content = re.sub(r'"icon":\s*"--"-"', '"icon": ">"', content)

# Fix any remaining unbalanced string issues from dash replacement
# Pattern: "some text --"something" -> fix the quote issue
content = content.replace('--"- ', '- ')
content = content.replace('--"-', '-')

# Parse test
try:
    ast.parse(content)
    print("Parse OK!")
except SyntaxError as e:
    print(f"Error at line {e.lineno}: {e.msg}")
    lines = content.split('\n')
    if e.lineno and e.lineno <= len(lines):
        print(f"  {lines[e.lineno-1].strip()[:120]}")

with open(path, 'w', encoding='utf-8') as f:
    f.write(content)
