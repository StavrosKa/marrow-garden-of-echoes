/**
 * @vitest-environment jsdom
 */
// The themed Home (art-and-theme Req 5.8): the backdrop of the owner's three forest files, the empty particle canvas, the title
// and one candle-lit panel that holds the text and the buttons in their keyboard order. Its look and motion are checked in
// homeCss.test.ts. The behaviour of Home is in Home.test.tsx, unchanged.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { GARDEN_COPY, LANDING_COPY } from '../copy/garden';
import { Home, HOME_BACKDROP, HOME_STEPS, HOME_TICKER } from './Home';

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

  it('shows the title, then one panel with its lines, the explanation, Start, "Try without camera" and the quiet line, in that order', () => {
    const { container } = render(<Home onStart={noop} onTryWithout={noop} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(copy.appName);
    const panel = container.querySelector('.garden-home__panel.garden-panel');
    expect(panel).not.toBeNull();
    const texts = Array.from(panel?.querySelectorAll('p, button') ?? []).map((node) => node.textContent);
    expect(texts).toEqual([
      LANDING_COPY.eyebrow,
      LANDING_COPY.pitch,
      GARDEN_COPY.camera.why,
      GARDEN_COPY.home.start,
      GARDEN_COPY.home.noCamera,
      GARDEN_COPY.home.how,
    ]);
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.start }).className).toContain('garden-button--primary');
  });

  it('5.9: the ticker reads its lines once; the second copy of the loop is hidden from assistive technology', () => {
    const { container } = render(<Home onStart={noop} onTryWithout={noop} />);
    const lists = container.querySelectorAll('.garden-home__ticker-list');
    expect(lists).toHaveLength(2);
    expect(lists[0]?.getAttribute('aria-hidden')).toBeNull();
    expect(lists[1]?.getAttribute('aria-hidden')).toBe('true');
    expect(Array.from(lists[0]?.querySelectorAll('li') ?? []).map((li) => li.textContent)).toEqual([...HOME_TICKER]);
  });

  it('5.9: the pills, the teaser still and "How to play" with its three cards in order, then the footer link', () => {
    const { container } = render(<Home onStart={noop} onTryWithout={noop} />);
    expect(screen.getByText(LANDING_COPY.tagline).tagName).toBe('P');
    expect(screen.getByText(LANDING_COPY.journey).tagName).toBe('P');
    expect(screen.getByRole('img', { name: LANDING_COPY.teaser }).tagName).toBe('FIGURE');
    expect(screen.getByRole('heading', { level: 2, name: LANDING_COPY.how.title })).not.toBeNull();
    const cards = Array.from(container.querySelectorAll('.garden-home__step'));
    expect(cards.map((card) => card.querySelector('h3')?.textContent)).toEqual(HOME_STEPS.map((step) => step.title));
    expect(HOME_STEPS.map((step) => step.title)).toEqual([LANDING_COPY.how.raiseTitle, LANDING_COPY.how.holdTitle, LANDING_COPY.how.leanTitle]);
    expect(cards.every((card) => card.querySelector('[data-art]')?.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(screen.getByText(LANDING_COPY.how.noCamera).tagName).toBe('P');
    expect(screen.getByRole('link', { name: LANDING_COPY.footer.source }).getAttribute('href')).toMatch(/^https:\/\/github\.com\//);
  });
});
