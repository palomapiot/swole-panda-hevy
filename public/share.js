// Shows the picture first, then hands it to the phone's own share menu: Instagram, WhatsApp and so on.
import { html, useState, useEffect, Top, Pick, I, ICON } from './ui.js';
import { poster } from './poster.js';
const canCopy = !!(navigator.clipboard?.write && window.ClipboardItem);
export function Share({ app, card }) {
  const [size, setSize] = useState('story'), [numbers, setNumbers] = useState(true), [pic, setPic] = useState(null);
  // The file is ready before the button is pressed, because phones only open the share menu right after a press.
  useEffect(() => { let on = true, url; setPic(null); poster(size, card, numbers, location.host).then((c) => new Promise((r) => c.toBlob(r, 'image/png'))).then((blob) => { if (!on) return; url = URL.createObjectURL(blob); setPic({ url, blob, file: new File([blob], `${size === 'story' ? 'panda-story' : 'panda-post'}.png`, { type: 'image/png' }) }); }).catch(() => on && app.toast('The picture could not be made. Try again.')); return () => { on = false; if (url) setTimeout(() => URL.revokeObjectURL(url), 5000); }; }, [size, numbers]);
  const can = pic && navigator.canShare?.({ files: [pic.file] }), text = `This is ${card.name}. It grows the muscles I train. ${location.origin}`;
  const share = async () => { try { await navigator.share({ files: [pic.file], text }); } catch (e) { if (e.name !== 'AbortError') app.toast('Sharing did not work here. Save the picture instead.'); } };
  const save = () => { const a = document.createElement('a'); a.href = pic.url; a.download = pic.file.name; a.click(); app.toast('Picture saved'); };
  const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pic.blob })]); app.toast('Picture copied'); } catch { app.toast('This browser could not copy it. Save it instead.'); } };
  return html`<${Top} title=${`Share ${card.name}`} onBack=${app.close}/><div class="wrap page"><${Pick} label="Picture size" value=${size} options=${[['story', 'Story'], ['post', 'Post or chat']]} onPick=${setSize}/>
    <div class="preview" aria-busy=${!pic}>${pic && html`<img src=${pic.url} alt=${`${card.name}, as it will look when you share it`}/>`}${!pic && html`<p class="soft" role="status">Making the picture…</p>`}</div>
    <div class="card"><label class="check"><input type="checkbox" checked=${numbers} onChange=${(e) => setNumbers(e.target.checked)}/><span><b>Show my sets and PRs</b><br/><span class="soft small">Off shows only the panda, its medals and what it says.</span></span></label></div>
    ${(can || (!pic && navigator.canShare)) && html`<button class="btn main big-btn" disabled=${!pic} onClick=${share}>${I(ICON.share)}Share</button>`}<div class="row"><button class=${`btn grow ${pic && !can ? 'main' : ''}`} disabled=${!pic} onClick=${save}>Save picture</button>${canCopy && html`<button class="btn grow" disabled=${!pic} onClick=${copy}>Copy picture</button>`}</div></div>`;
}
