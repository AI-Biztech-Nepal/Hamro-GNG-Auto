"use client"

import { useEffect, useRef, useState } from 'react';
import type { Vehicle } from '@/types/vehicle';
import { BikeCard } from '@/components/home/BikeCard';
import type { Badge } from '@/components/home/home-data';

const PER_LOAD = 8;

const shuffled = <T,>(list: T[]): T[] =>
  list.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/**
 * "Keep scrolling": the showroom without an end (owner, 20 Dec 2026). A round shows every bike once in a fresh order;
 * when a round is used up a new one starts, so the page never runs out. Built after the page is shown (random order),
 * so the first paint and the server's copy agree.
 */
export function KeepScrolling({ bikes, badges }: { bikes: Vehicle[]; badges: Map<string, Badge> }) {
  const [shown, setShown] = useState<{ key: string; bike: Vehicle }[]>([]);
  const queue = useRef<Vehicle[]>([]);
  const count = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const watcher = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    if (!bikes.length || !end.current) return;
    const more = () => {
      if (queue.current.length < PER_LOAD) {
        let next = shuffled(bikes);
        const last = queue.current[queue.current.length - 1];
        if (last && next.length > 1 && next[0].id === last.id) next = [...next.slice(1), next[0]];   // never the same bike twice in a row
        queue.current = queue.current.concat(next);
      }
      const batch = queue.current.splice(0, PER_LOAD).map(bike => ({ key: `${count.current++}-${bike.id}`, bike }));
      setShown(prev => prev.concat(batch));
    };
    watcher.current = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) more();
    }, { rootMargin: '700px 0px' });
    watcher.current.observe(end.current);
    return () => watcher.current?.disconnect();
  }, [bikes]);

  // After each batch is on the page, look again: while the end marker is still within reach of the screen, load the next one.
  useEffect(() => {
    if (!shown.length || !end.current || !watcher.current) return;
    watcher.current.unobserve(end.current);
    watcher.current.observe(end.current);
  }, [shown.length]);

  if (!bikes.length) return null;
  return (
    <section className="py-8" aria-label="Keep scrolling">
      <div className="mb-4 border-b border-border pb-2">
        <h2 className="font-headline text-xl font-bold tracking-tight text-foreground md:text-2xl">Keep scrolling</h2>
        <p className="mt-0.5 text-xs text-muted-foreground md:text-sm">More from the showroom, for as long as you like</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map(({ key, bike }) => (
          <BikeCard key={key} vehicle={bike} badge={badges.get(bike.id)} />
        ))}
      </div>
      <div ref={end} className="h-10" aria-hidden="true" />
    </section>
  );
}
