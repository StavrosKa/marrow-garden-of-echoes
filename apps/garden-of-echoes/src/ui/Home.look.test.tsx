/**
 * @vitest-environment jsdom
 */
// The themed Home (art-and-theme Req 5.8): the backdrop of the owner's three forest files, the empty particle canvas, the title
// and one candle-lit panel that holds the text and the buttons in their keyboard order. Its look and motion are checked in
// homeCss.test.ts. The behaviour of Home is in Home.test.tsx, unchanged.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { GARDEN_COPY } from '../copy/garden';
import { Home, HOME_BACKDROP } from './Home';

const noop = (): void => undefined;

describe('the themed Home (art-and-theme Req 5.8)', () => {
  it('draws the backdrop from the sky, hills and far trees, farthest first, hidden from assistive technology', () => {
    const { container } = render(<Home onStart={noop} onTryWithout={noop} />);
    const backdrop = container.querySelector('.garden-home__backdrop');
    expect(backdrop?.getAttribute('aria-hidden')).toBe('true');
    expect(Array.from(backdrop?.querySelectorAll('[data-art]') ?? []).map((layer) => layer.getAttribute('data-art'))).toEqual([...HOME_BACKDROP]);
    expect(HOME_BACKDROP).toEqual(['forest-sky', 'forest-hills', 'forest-fartrees-a']);
  });

  it('has the particle canvas over the backdrop, hidden from assistive technology and with no content of its own', () => {
    const { container } = render(<Home onStart={noop} onTryWithout={noop} />);
    const canvas = container.querySelector('canvas[data-home-particles]');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas?.childNodes).toHaveLength(0);
  });

  it('shows the title, then one panel with the explanation, Start, "Try without camera" and the quiet line, in that order', () => {
    const { container } = render(<Home onStart={noop} onTryWithout={noop} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(copy.appName);
    const panel = container.querySelector('.garden-home__panel.garden-panel');
    expect(panel).not.toBeNull();
    const texts = Array.from(panel?.querySelectorAll('p, button') ?? []).map((node) => node.textContent);
    expect(texts).toEqual([GARDEN_COPY.camera.why, GARDEN_COPY.home.start, GARDEN_COPY.home.noCamera, GARDEN_COPY.home.how]);
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.start }).className).toContain('garden-button--primary');
  });

});
