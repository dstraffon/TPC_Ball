import { CARS, COLORS, ColorId, HATS, SKINS, Style, ids, painted } from '../racers';
import { portrait } from '../render/portrait';
import { paintSkin } from '../render/skins';

const $ = (id: string) => document.getElementById(id)!;
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** The screen where a player picks their car, hat, skin and color. */
export class Garage {
  onChange: (s: Style) => void = () => {};
  onDone: () => void = () => {};
  /** Dragging across the stage turns it, by this many radians. */
  onSpin: (by: number) => void = () => {};
  private style!: Style;
  /** Colors that friends in the lobby are wearing, and who. */
  private taken = new Map<ColorId, string>();
  /** Counts redraws, so that a newer one stops an older one. */
  private drawing = 0;

  constructor() {
    const tiles = (key: keyof Style, list: Record<string, string>) =>
      Object.entries(list).map(([id, name]) => `<label class="tile"><input type="radio" name="${key}" value="${id}"><span>${key === 'skin' ? '<canvas width="128" height="128"></canvas>' : '<img alt="">'}<b>${name}</b></span></label>`).join('');
    $('pick-car').innerHTML = tiles('car', CARS);
    $('pick-hat').innerHTML = tiles('hat', HATS);
    $('pick-skin').innerHTML = tiles('skin', SKINS);
    $('pick-color').innerHTML = ids(COLORS).map((id) => `<label class="swatch" title="${COLORS[id].name}"><input type="radio" name="color" value="${id}" aria-label="${COLORS[id].name}"><i style="background:${COLORS[id].color}"></i></label>`).join('');
    const form = $('garage-form');
    form.addEventListener('change', (e) => {
      const { name, value } = e.target as HTMLInputElement;
      if (name === 'tab') this.tab(value);
      else this.set({ ...this.style, [name]: value });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.onDone();
    });
    $('surprise').addEventListener('click', () => {
      this.set({ car: any(ids(CARS).filter((c) => c !== 'ball')), hat: any(ids(HATS)), skin: any(ids(SKINS)), color: any(ids(COLORS).filter((c) => !this.taken.has(c))) });
    });
    let x = 0;
    const stage = $('garage');
    stage.addEventListener('pointerdown', (e) => {
      if (e.target !== stage) return;
      x = e.clientX;
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!stage.hasPointerCapture(e.pointerId)) return;
      this.onSpin((e.clientX - x) * 0.011);
      x = e.clientX;
    });
  }

  open(style: Style) {
    this.tab('car');
    this.show(style);
  }

  private tab(name: string) {
    for (const t of ['car', 'hat', 'paint']) {
      $(`tab-${t}`).hidden = t !== name;
      (document.querySelector(`#garage-tabs [value=${t}]`) as HTMLInputElement).checked = t === name;
    }
  }

  private set(s: Style) {
    this.show(s);
    this.onChange(s);
  }

  /** Marks what is chosen and redraws the tiles that changed with it. */
  private show(s: Style) {
    const old = this.style;
    this.style = s;
    for (const k of ids(s)) document.querySelectorAll<HTMLInputElement>(`#garage-form [name=${k}]`).forEach((i) => (i.checked = i.value === s[k]));
    this.note();
    const { color, accent } = COLORS[s.color];
    if (old?.color !== s.color)
      document.querySelectorAll<HTMLCanvasElement>('#pick-skin canvas').forEach((cv, i) => {
        const c = cv.getContext('2d')!;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = color;
        c.fillRect(0, 0, 128, 128);
        c.translate(64, 64);
        c.scale(66, -66);
        c.fillStyle = accent;
        paintSkin[ids(SKINS)[i]](c, 'top');
      });
    // A few at a time, so that a click never stalls the turntable.
    const run = ++this.drawing;
    const todo = [
      ...[...document.querySelectorAll<HTMLInputElement>('#pick-car input')].map((i) => ({ i, r: painted('', { ...s, car: i.value as Style['car'] }), shot: 'ride' as const })),
      ...[...document.querySelectorAll<HTMLInputElement>('#pick-hat input')].map((i) => ({ i, r: painted('', { ...s, hat: i.value as Style['hat'] }), shot: 'hat' as const })),
    ];
    const step = () => {
      if (run !== this.drawing) return;
      for (const { i, r, shot } of todo.splice(0, 2)) (i.parentElement!.querySelector('img') as HTMLImageElement).src = portrait(r, shot);
      if (todo.length) setTimeout(step, 16);
    };
    step();
  }

  /** Colors other people have. Nobody can share one, or you could not tell who is who. */
  reserve(taken: Map<ColorId, string>) {
    this.taken = taken;
    document.querySelectorAll<HTMLInputElement>('#pick-color input').forEach((i) => {
      const who = taken.get(i.value as ColorId);
      i.disabled = who !== undefined;
      i.parentElement!.title = who === undefined ? COLORS[i.value as ColorId].name : `${COLORS[i.value as ColorId].name}, taken by ${who}`;
    });
    if (this.style) this.note();
  }
  private note() {
    const who = this.taken.get(this.style.color);
    $('garage-note').textContent = who === undefined ? '' : `${who} has ${COLORS[this.style.color].name.toLowerCase()} already, so you get another color.`;
  }
}
