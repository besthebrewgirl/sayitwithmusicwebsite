// Lesson audio: each player looks for its own file under /curriculum-audio/. One plays at a time.
{
  let now; const t = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const PLAY = document.querySelector('[data-hook=play] svg')?.outerHTML, STOP = '<svg viewBox="0 0 18 20" aria-hidden="true"><path fill="currentColor" d="M2 1h5v18H2zM11 1h5v18h-5z"/></svg>';
  document.querySelectorAll('[data-hook=player]').forEach((p) => {
    const b = p.querySelector('[data-hook=play]'), r = p.querySelector('input[type=range]'), s = p.querySelector('[data-hook=timeStamp]'), name = p.querySelector('[data-hook=trackName]').textContent;
    const total = s.textContent.split('/')[1]?.trim() || '00:00'; let a;
    b.setAttribute('aria-label', 'Play ' + name); r.setAttribute('aria-label', 'Position in ' + name); r.disabled = true;
    const face = (on) => { b.innerHTML = on ? STOP : PLAY; b.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + name); };
    b.addEventListener('click', async () => {
      if (a && !a.paused) return a.pause();
      if (!a) {
        a = new Audio('/curriculum-audio/' + p.dataset.audio);
        a.addEventListener('timeupdate', () => { r.disabled = false; r.max = a.duration || r.max; r.value = a.currentTime; s.textContent = `${t(a.currentTime)} / ${total}`; });
        a.addEventListener('pause', () => face(false)); a.addEventListener('play', () => face(true));
        r.addEventListener('input', () => { a.currentTime = +r.value; });
      }
      if (now && now !== a) now.pause(); now = a;
      try { await a.play(); p.querySelector('.siwm-wait')?.remove(); }
      catch { a = null; face(false); if (!p.querySelector('.siwm-wait')) p.insertAdjacentHTML('beforeend', '<p class="siwm-wait" role="status">This recording has not been added yet.</p>'); }
    });
  });
}
