// The only module of the package that imports PixiJS at run time (design 1.2, 7.4). It adapts the
// Pixi objects to the ports of ports.ts. No test loads this file.
import { Application, Container, Graphics, Sprite, Texture, type TextureSourceLike } from 'pixi.js';
import type {
  AppInitOptions,
  ContainerLike,
  GraphicsLike,
  HostLike,
  PixiApplicationLike,
  PixiPorts,
  SpriteLike,
} from './ports';

class PixiGraphics implements GraphicsLike {
  constructor(readonly native: Graphics) {}

  get x(): number {
    return this.native.x;
  }
  set x(value: number) {
    this.native.x = value;
  }
  get y(): number {
    return this.native.y;
  }
  set y(value: number) {
    this.native.y = value;
  }
  get scale(): number {
    return this.native.scale.x;
  }
  set scale(value: number) {
    this.native.scale.set(value);
  }
  get visible(): boolean {
    return this.native.visible;
  }
  set visible(value: boolean) {
    this.native.visible = value;
  }
  get alpha(): number {
    return this.native.alpha;
  }
  set alpha(value: number) {
    this.native.alpha = value;
  }
  clear(): void {
    this.native.clear();
  }
  rect(x: number, y: number, width: number, height: number): void {
    this.native.rect(x, y, width, height);
  }
  ellipse(x: number, y: number, radiusX: number, radiusY: number): void {
    this.native.ellipse(x, y, radiusX, radiusY);
  }
  roundRect(x: number, y: number, width: number, height: number, radius: number): void {
    this.native.roundRect(x, y, width, height, radius);
  }
  circle(x: number, y: number, radius: number): void {
    this.native.circle(x, y, radius);
  }
  fill(colour: number, alpha?: number): void {
    this.native.fill(alpha === undefined ? colour : { color: colour, alpha });
  }
}

/**
 * One texture per source, kept while the source lives: a scene rebuild (a backdrop switch) reuses the uploaded art.
 * Sprites are destroyed without their texture.
 */
const textures = new WeakMap<object, Texture>();

function textureOf(source: unknown): Texture {
  const key = source as object;
  const known = textures.get(key);
  if (known !== undefined) return known;
  const texture = Texture.from(source as TextureSourceLike);
  textures.set(key, texture);
  return texture;
}

/**
 * A sprite whose box is set by x, y, width and height. A flip mirrors the texture inside the same box. The texture's anchor
 * sits at the pivot (the mirrored point when flipped) and the sprite's position at the same point of the box, so the box is
 * the same for any pivot, and a rotation turns the sprite about that point (art-and-theme design 5b).
 */
class PixiSprite implements SpriteLike {
  private box = { x: 0, y: 0, width: 0, height: 0 };
  private flipped = false;
  private pivot = { x: 0, y: 0 };

  constructor(readonly native: Sprite) {}

  private layout(): void {
    const { x, y, width, height } = this.box;
    this.native.width = width;
    this.native.height = height;
    this.native.scale.x = this.flipped ? -Math.abs(this.native.scale.x) : Math.abs(this.native.scale.x);
    this.native.anchor.set(this.flipped ? 1 - this.pivot.x : this.pivot.x, this.pivot.y);
    this.native.x = x + this.pivot.x * width;
    this.native.y = y + this.pivot.y * height;
  }

  get x(): number {
    return this.box.x;
  }
  set x(value: number) {
    this.box.x = value;
    this.layout();
  }
  get y(): number {
    return this.box.y;
  }
  set y(value: number) {
    this.box.y = value;
    this.layout();
  }
  get width(): number {
    return this.box.width;
  }
  set width(value: number) {
    this.box.width = value;
    this.layout();
  }
  get height(): number {
    return this.box.height;
  }
  set height(value: number) {
    this.box.height = value;
    this.layout();
  }
  get flipX(): boolean {
    return this.flipped;
  }
  set flipX(value: boolean) {
    this.flipped = value;
    this.layout();
  }
  get pivotX(): number {
    return this.pivot.x;
  }
  set pivotX(value: number) {
    this.pivot.x = value;
    this.layout();
  }
  get pivotY(): number {
    return this.pivot.y;
  }
  set pivotY(value: number) {
    this.pivot.y = value;
    this.layout();
  }
  get rotation(): number {
    return this.native.rotation;
  }
  set rotation(value: number) {
    this.native.rotation = value;
  }
  get alpha(): number {
    return this.native.alpha;
  }
  set alpha(value: number) {
    this.native.alpha = value;
  }
  get visible(): boolean {
    return this.native.visible;
  }
  set visible(value: boolean) {
    this.native.visible = value;
  }
}

class PixiContainer implements ContainerLike {
  constructor(readonly native: Container) {}

  get x(): number {
    return this.native.x;
  }
  set x(value: number) {
    this.native.x = value;
  }
  get y(): number {
    return this.native.y;
  }
  set y(value: number) {
    this.native.y = value;
  }
  get scale(): number {
    return this.native.scale.x;
  }
  set scale(value: number) {
    this.native.scale.set(value);
  }
  get visible(): boolean {
    return this.native.visible;
  }
  set visible(value: boolean) {
    this.native.visible = value;
  }
  get alpha(): number {
    return this.native.alpha;
  }
  set alpha(value: number) {
    this.native.alpha = value;
  }
  addChild(child: ContainerLike | GraphicsLike | SpriteLike): void {
    if (child instanceof PixiContainer || child instanceof PixiGraphics || child instanceof PixiSprite) {
      this.native.addChild(child.native);
      return;
    }
    throw new Error('world-view: addChild received an object that is not a Pixi adapter');
  }
  removeChildren(): void {
    // A sprite's texture is shared through textureOf, so only the display object is destroyed.
    for (const child of this.native.removeChildren()) child.destroy({ texture: false, textureSource: false });
  }
}

class PixiApplication implements PixiApplicationLike {
  private readonly app = new Application();

  get stage(): ContainerLike {
    return new PixiContainer(this.app.stage);
  }
  get canvas(): unknown {
    return this.app.canvas;
  }
  init(options: AppInitOptions): Promise<void> {
    return this.app.init(options);
  }
  resize(width: number, height: number, resolution: number): void {
    this.app.renderer.resize(width, height, resolution);
  }
  render(): void {
    this.app.render();
  }
  destroy(rendererOptions: { removeView: boolean }, options: { children: boolean }): void {
    this.app.destroy(rendererOptions, options);
  }
}

export function createPixiPorts(): PixiPorts {
  return {
    requestFrame: (callback) => requestAnimationFrame(callback),
    cancelFrame: (handle) => cancelAnimationFrame(handle),
    devicePixelRatio: () => window.devicePixelRatio,
    observeSize: (host: HostLike, callback: () => void) => {
      const observer = new ResizeObserver(() => callback());
      observer.observe(host as HTMLElement);
      return () => observer.disconnect();
    },
    attachView: (host: HostLike, view: unknown) => {
      (host as HTMLElement).appendChild(view as HTMLCanvasElement);
    },
    createApplication: () => new PixiApplication(),
    createContainer: () => new PixiContainer(new Container()),
    createGraphics: () => new PixiGraphics(new Graphics()),
    createSprite: (source: unknown) => new PixiSprite(new Sprite(textureOf(source))),
  };
}
