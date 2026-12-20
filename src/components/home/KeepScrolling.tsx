"use client"

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Vehicle } from '@/types/vehicle';
import { BikeCard } from '@/components/home/BikeCard';
import type { Badge } from '@/components/home/home-data';

const PER_LOAD = 8;

const shuffled = <T,>(list: T[]): T[] =>
  list.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/**
 * "Keep scrolling": the bikes that are not in the rows above, each once, loaded as the visitor scrolls (owner, 20 Dec 2026:
 * no duplicates). Shuffled after the page is shown, so the first paint and the server's copy agree.
 */
export function KeepScrolling({ bikes, above, badges }: { bikes: Vehicle[]; above: Set<string>; badges: Map<string, Badge> }) {
  const [order, setOrder] = useState<Vehicle[]>([]);
  const [count, setCount] = useState(PER_LOAD);
  const end = useRef<HTMLDivElement>(null);
  const rest = useMemo(() => order.filter(b => !above.has(b.id)), [order, above]);
  const more = count < rest.length;

  useEffect(() => setOrder(shuffled(bikes)), [bikes]);

  // Re-made after each batch, so a marker still within reach of the screen loads the next one.
  useEffect(() => {
    if (!more || !end.current) return;
    const watcher = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) setCount(n => n + PER_LOAD);
    }, { rootMargin: '700px 0px' });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [more, count]);

  if (!rest.length) return null;
  return (
    <section className="py-8" aria-label="Keep scrolling">
      <div className="mb-4 border-b border-border pb-2">
        <h2 className="font-headline text-xl font-bold tracking-tight text-foreground md:text-2xl">Keep scrolling</h2>
        <p className="mt-0.5 text-xs text-muted-foreground md:text-sm">More bikes and scooters from the showroom</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {rest.slice(0, count).map(bike => (
          <BikeCard key={bike.id} vehicle={bike} badge={badges.get(bike.id)} />
        ))}
      </div>
      {more && <div ref={end} className="h-10" aria-hidden="true" />}
    </section>
  );
}
