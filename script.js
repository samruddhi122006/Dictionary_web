// script.js — Dictionary Pro (complete)

// API endpoints
const DICT_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const DATAMUSE_SUG = 'https://api.datamuse.com/sug?s=';
const DATAMUSE_SYN = 'https://api.datamuse.com/words?rel_syn=';
const DATAMUSE_ANT = 'https://api.datamuse.com/words?rel_ant=';

// DOM elements (must match index.html)
const inp = document.getElementById('inp-word');
const btn = document.getElementById('search-btn');
const result = document.getElementById('result');
const sound = document.getElementById('sound');
const suggestionsEl = document.getElementById('suggestions');
const loader = document.getElementById('loader');
const recentEl = document.getElementById('recent');
const favoritesEl = document.getElementById('favorites');
const clearHistoryBtn = document.getElementById('clear-history');
const toggleTheme = document.getElementById('toggle-theme');
const waveform = document.getElementById('waveform');
const wordOfDayBtn = document.getElementById('word-of-day');

// Basic guard if something is missing in HTML
if (!inp || !btn || !result || !suggestionsEl || !loader) {
  console.error('Some required DOM elements are missing. Check index.html IDs.');
}

// state persisted in localStorage
let recent = JSON.parse(localStorage.getItem('dict_recent') || '[]');
let favorites = JSON.parse(localStorage.getItem('dict_fav') || '[]');
let currentAudioSrc = '';

// helpers
function showLoader(show) {
  if (!loader) return;
  loader.classList.toggle('hidden', !show);
}

function updateLists() {
  // update recent
  if (recentEl) {
    recentEl.innerHTML = recent.length
      ? recent.slice().reverse().map(w => `<li>${escapeHtml(w)} <button data-word="${escapeAttr(w)}" class="reuse">🔁</button></li>`).join('')
      : '<p style="color:var(--muted)">No recent</p>';
  }

  // update favorites
  if (favoritesEl) {
    favoritesEl.innerHTML = favorites.length
      ? favorites.map(w => `<li>${escapeHtml(w)} <button data-word="${escapeAttr(w)}" class="reuse">🔁</button></li>`).join('')
      : '<p style="color:var(--muted)">No favorites</p>';
  }
}

function saveRecent(word) {
  if (!word) return;
  // keep unique
  recent = recent.filter(w => w.toLowerCase() !== word.toLowerCase());
  recent.push(word);
  if (recent.length > 15) recent.shift();
  localStorage.setItem('dict_recent', JSON.stringify(recent));
  updateLists();
}

function toggleFavorite(word) {
  const idx = favorites.findIndex(w => w.toLowerCase() === word.toLowerCase());
  if (idx === -1) favorites.push(word);
  else favorites.splice(idx, 1);
  localStorage.setItem('dict_fav', JSON.stringify(favorites));
  updateLists();
}

// simple escaper for innerHTML insertion safety
function escapeHtml(str) {
  return (str + '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
// for attribute values
function escapeAttr(str) {
  return (str + '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// datamuse helper
function datamuseList(url) {
  return fetch(url)
    .then(r => r.json())
    .then(arr => (Array.isArray(arr) ? arr.slice(0, 7).map(x => x.word || x) : []))
    .catch(() => []);
}

// SUGGESTIONS: debounce input and fetch datamuse suggestions
let sugTimeout = null;
inp && inp.addEventListener('input', (e) => {
  const q = e.target.value.trim();
  if (sugTimeout) clearTimeout(sugTimeout);
  if (!q) {
    suggestionsEl.classList.remove('show');
    suggestionsEl.innerHTML = '';
    return;
  }
  sugTimeout = setTimeout(() => {
    fetch(DATAMUSE_SUG + encodeURIComponent(q))
      .then(r => r.json())
      .then(list => {
        suggestionsEl.innerHTML = list.slice(0, 8).map(item => `<li data-word="${escapeAttr(item.word)}">${escapeHtml(item.word)}</li>`).join('');
        suggestionsEl.classList.toggle('show', list.length > 0);
      })
      .catch(() => {
        suggestionsEl.classList.remove('show');
      });
  }, 180);
});

// click suggestion -> search
suggestionsEl && suggestionsEl.addEventListener('click', (ev) => {
  const li = ev.target.closest('li');
  if (!li) return;
  const w = li.dataset.word;
  inp.value = w;
  suggestionsEl.classList.remove('show');
  doSearch(w);
});

// Enter and button click
inp && inp.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doSearch(inp.value.trim());
});
btn && btn.addEventListener('click', () => doSearch(inp.value.trim()));

// clear history
clearHistoryBtn && clearHistoryBtn.addEventListener('click', () => {
  recent = [];
  localStorage.setItem('dict_recent', JSON.stringify(recent));
  updateLists();
});

// reuse buttons (recent/favorites) via event delegation
document.addEventListener('click', (e) => {
  const reuse = e.target.closest('button.reuse');
  if (reuse) {
    const w = reuse.dataset.word;
    if (w) {
      inp.value = w;
      doSearch(w);
    }
  }
});

// theme toggle
toggleTheme && toggleTheme.addEventListener('click', () => {
  const root = document.documentElement;
  const isDark = root.getAttribute('data-theme') === 'dark';
  if (isDark) {
    root.removeAttribute('data-theme');
    toggleTheme.innerHTML = '<i class="fas fa-moon"></i>';
  } else {
    root.setAttribute('data-theme', 'dark');
    toggleTheme.innerHTML = '<i class="fas fa-sun"></i>';
  }
  waveform && waveform.classList.toggle('dark', root.getAttribute('data-theme') === 'dark');
});

// Word of the Day (local curated list)
const curated = ['serendipity', 'eloquent', 'ephemeral', 'prodigious', 'ubiquitous', 'plethora', 'cathartic', 'aesthetic', 'ameliorate', 'melancholy'];
wordOfDayBtn && wordOfDayBtn.addEventListener('click', () => {
  const w = curated[Math.floor(Math.random() * curated.length)];
  inp.value = w;
  doSearch(w);
});

// audio waveform show/hide
sound && sound.addEventListener('play', () => waveform && waveform.classList.remove('hidden'));
sound && sound.addEventListener('ended', () => waveform && waveform.classList.add('hidden'));
sound && sound.addEventListener('pause', () => waveform && waveform.classList.add('hidden'));

// main search function
async function doSearch(word) {
  word = (word || '').trim();
  if (!word) {
    result.innerHTML = `<h3 class="error">Type a word to search.</h3>`;
    return;
  }

  showLoader(true);
  suggestionsEl.classList.remove('show');

  try {
    const res = await fetch(DICT_URL + encodeURIComponent(word));
    const data = await res.json();
    showLoader(false);

    if (!data || data.title === 'No Definitions Found') {
      result.innerHTML = `<h3 class="error">No definitions found for "${escapeHtml(word)}".</h3>`;
      return;
    }

    const w = data[0];

    // Pick first useful audio (normalize URL if necessary)
    let audio = '';
    if (w.phonetics && w.phonetics.length) {
      const p = w.phonetics.find(p => p.audio && p.audio.trim());
      if (p) {
        audio = p.audio.trim();
        // normalize protocol-less urls
        if (audio.startsWith('//')) audio = 'https:' + audio;
        if (!/^https?:\/\//.test(audio)) {
          // some APIs return relative or broken formats; try prefix https:
          audio = 'https://' + audio.replace(/^\/+/, '');
        }
      }
    }

    // Build HTML for results
    let html = `
      <div class="word-header">
        <div>
          <h2>${escapeHtml(w.word)}</h2>
          <div class="meta">${escapeHtml(w.phonetic || '')} <span style="margin-left:10px">(${escapeHtml(w.origin || '')})</span></div>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn" id="fav-btn">${favorites.find(f => f.toLowerCase() === w.word.toLowerCase()) ? '★' : '☆'}</button>
          <button class="btn" id="play-audio"><i class="fas fa-volume-up"></i></button>
        </div>
      </div>
    `;

    // Meanings (all)
    html += `<div class="meanings">`;
    (w.meanings || []).forEach((m) => {
      html += `<div class="meaning"><strong>${escapeHtml(m.partOfSpeech || '')}</strong>`;
      (m.definitions || []).forEach((d, idx) => {
        html += `<p><strong>${idx + 1}.</strong> ${escapeHtml(d.definition || '')}</p>`;
        if (d.example) html += `<p style="font-style:italic;margin-top:6px">"${escapeHtml(d.example)}"</p>`;
      });
      html += `</div>`;
    });
    html += `</div>`;

    // Collect synonyms and antonyms from definitions if available
    let syns = [];
    let ants = [];
    (w.meanings || []).some(m => m.definitions && m.definitions.some(d => {
      if (d.synonyms && d.synonyms.length) { syns = d.synonyms; return true; }
      return false;
    }));
    (w.meanings || []).some(m => m.definitions && m.definitions.some(d => {
      if (d.antonyms && d.antonyms.length) { ants = d.antonyms; return true; }
      return false;
    }));

    // Fallback to Datamuse if none found
    if (!syns.length) syns = await datamuseList(DATAMUSE_SYN + encodeURIComponent(w.word));
    if (!ants.length) ants = await datamuseList(DATAMUSE_ANT + encodeURIComponent(w.word));

    html += `<div class="syn-ant">`;
    html += `<div class="box"><strong>Synonyms</strong><div class="tags">${(syns.length ? syns.slice(0, 8).map(s => `<span class="tag">${escapeHtml(s)}</span>`).join('') : '<span class="tag">None found</span>')}</div></div>`;
    html += `<div class="box"><strong>Antonyms</strong><div class="tags">${(ants.length ? ants.slice(0, 8).map(s => `<span class="tag">${escapeHtml(s)}</span>`).join('') : '<span class="tag">None found</span>')}</div></div>`;
    html += `</div>`;

    result.innerHTML = html;

    // attach audio
    if (audio) {
      try {
        sound.src = audio;
        currentAudioSrc = audio;
      } catch (err) {
        console.warn('Failed to set audio src', err);
        sound.removeAttribute('src');
        currentAudioSrc = '';
      }
    } else {
      sound.removeAttribute('src');
      currentAudioSrc = '';
    }

    // wire play-audio button
    const playBtn = document.getElementById('play-audio');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        if (sound && sound.src) {
          sound.play().catch(err => {
            // autoplay policies may block play; show waveform anyway when user triggers
            console.warn('Audio play failed:', err);
          });
        } else {
          alert('No pronunciation available.');
        }
      });
    }

    // wire favorite button
    const favBtn = document.getElementById('fav-btn');
    if (favBtn) {
      favBtn.addEventListener('click', (ev) => {
        toggleFavorite(w.word);
        ev.currentTarget.textContent = favorites.find(f => f.toLowerCase() === w.word.toLowerCase()) ? '★' : '☆';
      });
    }

    // save recent
    saveRecent(w.word);
  } catch (err) {
    console.error(err);
    showLoader(false);
    result.innerHTML = `<h3 class="error">An error occurred. Please try again.</h3>`;
  }
}

// initial setup
updateLists();

// keyboard accessibility: Escape clears suggestions
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    suggestionsEl && suggestionsEl.classList.remove('show');
  }
});

// initial theme based on system preference
if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
  document.documentElement.setAttribute('data-theme', 'dark');
  if (toggleTheme) toggleTheme.innerHTML = '<i class="fas fa-sun"></i>';
}

// End of script.js
