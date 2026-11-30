path = r'c:\Users\Xavier\Documents\Nocturia V\src\lib\heiwa.server.ts'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

old = """  .handler(async ({ data }) => {
    try {
      const res = await heiwaFetch(`/anime/${encodeURIComponent(data.id)}`);"""

new = """  .handler(async ({ data }) => {
    if (!data.id || data.id === 'undefined' || data.id.trim().length === 0) {
      return { available: false, reason: 'Identifiant HeiwaStream invalide.' };
    }
    try {
      const res = await heiwaFetch(`/anime/${encodeURIComponent(data.id)}`);"""

if old in content:
    content = content.replace(old, new, 1)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)
    print('Garde ajoutée dans getHeiwaAnime')
else:
    print('Ancien texte non trouvé')
    idx = content.find('getHeiwaAnime = createServerFn')
    if idx >= 0:
        print(repr(content[idx:idx+300]))
