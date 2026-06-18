import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, EmptyState } from '@ds/primitives';
import { TrashIcon } from '@ds/icons';
import { Container } from '@ds/layout';
import { cn } from '@ds/utils/cn';
import { useUseCases } from '@composition/ContainerProvider';
import { useCart } from '@/ui/hooks/useCart';
import { useRequireUser } from '@/ui/hooks/useRequireUser';
import { useRayonStore } from '@/ui/store';
import { buildSortedAisles } from '@/ui/store/selectors';
import type { Aisle, AisleId } from '@domain/aisle';
import type { CartExtraId } from '@domain/cart';
import type { Ingredient } from '@domain/ingredient';

interface Suggestion {
  ingredient: Ingredient;
  aisle: Aisle | undefined;
}

export function ProductsScreen() {
  const uc = useUseCases();
  const userId = useRequireUser();
  const rawAisles = useRayonStore((s) => s.aisles);
  const ingredients = useRayonStore((s) => s.ingredients);
  const aisles = useMemo(() => buildSortedAisles(rawAisles), [rawAisles]);
  const cart = useCart();

  const [name, setName] = useState('');
  const [aisleId, setAisleId] = useState<AisleId | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!aisleId && aisles.length > 0) setAisleId(aisles[0].id);
  }, [aisles, aisleId]);

  const aisleById = useMemo(() => {
    const map = new Map<string, Aisle>();
    for (const a of aisles) map.set(a.id, a);
    return map;
  }, [aisles]);

  const suggestions = useMemo((): Suggestion[] => {
    const q = name.trim().toLowerCase();
    if (q.length === 0) return [];
    return ingredients
      .filter((ing) => ing.name.toLowerCase().includes(q))
      .slice(0, 8)
      .map((ing) => ({ ingredient: ing, aisle: aisleById.get(ing.aisleId) }));
  }, [name, ingredients, aisleById]);

  const pickSuggestion = (s: Suggestion) => {
    setName(s.ingredient.name);
    setAisleId(s.ingredient.aisleId);
    setShowSuggestions(false);
  };

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || !aisleId) return;

    const existing = ingredients.find(
      (ing) =>
        ing.name.toLowerCase() === trimmed.toLowerCase() &&
        ing.aisleId === aisleId
    );

    if (!existing) {
      const created = await uc.ingredients.create(userId, {
        name: trimmed,
        aisleId,
      });
      useRayonStore.getState().upsertIngredient(created);
    }

    await cart.addExtra(trimmed, aisleId);
    setName('');
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  const extras = cart.cartExtras;
  const extrasByAisle = useMemo(() => {
    const groups = new Map<string, typeof extras>();
    for (const e of extras) {
      const key = e.aisleId as string;
      const arr = groups.get(key) ?? [];
      arr.push(e);
      groups.set(key, arr);
    }
    return aisles
      .filter((a) => groups.has(a.id))
      .map((a) => ({ aisle: a, items: groups.get(a.id)! }));
  }, [extras, aisles]);

  return (
    <div className="min-h-full bg-bg pb-24 md:pb-12 relative">
      <div className="sticky top-0 z-20 bg-[rgba(250,248,243,0.92)] backdrop-blur-[12px] border-b border-[var(--hairline)]">
        <Container width="default" className="pt-4 md:pt-6 pb-3.5">
          <div className="text-[11px] tracking-[0.14em] uppercase text-[var(--muted)]">
            {extras.length} produit{extras.length > 1 ? 's' : ''}
          </div>
          <h1 className="m-0 mt-1 font-serif font-medium tracking-[-0.025em] text-[26px] md:text-[38px]">
            Produits
          </h1>
        </Container>
      </div>

      <Container width="default" className="pt-5 md:pt-6">
        <div className="flex flex-col gap-3.5">
          <div className="relative">
            <div className="text-[12px] text-[var(--muted)] mb-1.5">
              Ajouter un article
            </div>
            <input
              ref={inputRef}
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void submit();
                if (e.key === 'Escape') setShowSuggestions(false);
              }}
              placeholder="ex : Sopalin, Café, Lessive…"
              className="w-full h-11 px-3.5 rounded-[12px] border border-[var(--hairline-strong)] bg-card text-[14.5px] outline-none"
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-card rounded-[12px] border border-[var(--hairline-strong)] shadow-[0_4px_16px_rgba(28,26,22,0.08)] overflow-hidden">
                {suggestions.map((s) => (
                  <button
                    key={s.ingredient.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickSuggestion(s)}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 border-0 bg-transparent hover:bg-[rgba(28,26,22,0.04)] cursor-pointer text-left text-[14px] text-ink border-b border-[rgba(28,26,22,0.04)] last:border-b-0"
                  >
                    {s.aisle && (
                      <span className="text-[15px] shrink-0">
                        {s.aisle.emoji}
                      </span>
                    )}
                    <span className="flex-1 min-w-0">{s.ingredient.name}</span>
                    {s.aisle && (
                      <span className="text-[11px] text-[var(--muted)] shrink-0">
                        {s.aisle.name}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <div className="text-[12px] text-[var(--muted)] mb-1.5">Rayon</div>
            <div className="grid grid-cols-2 gap-1.5">
              {aisles.map((a) => {
                const selected = aisleId === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAisleId(a.id)}
                    className={
                      'h-11 px-3 rounded-[12px] cursor-pointer text-[13.5px] flex items-center gap-2.5 text-left ' +
                      (selected
                        ? 'border-[1.5px] border-ink bg-[rgba(28,26,22,0.04)]'
                        : 'border border-[var(--hairline-strong)] bg-card hover:bg-[rgba(28,26,22,0.02)]')
                    }
                  >
                    <span>{a.emoji}</span>
                    {a.name}
                  </button>
                );
              })}
            </div>
          </div>
          <Button
            variant="solid"
            onClick={submit}
            fullWidth
            disabled={!name.trim() || !aisleId}
          >
            Ajouter
          </Button>
        </div>

        {extras.length === 0 ? (
          <EmptyState
            emoji="🧴"
            title="Aucun produit"
            description="Ajoute des articles qui ne font partie d'aucune recette : sopalin, lessive, café…"
          />
        ) : (
          <div className="mt-8">
            <div className="text-[12px] text-[var(--muted)] mb-3">
              {extras.length} produit{extras.length > 1 ? 's' : ''} dans la
              liste
            </div>
            {extrasByAisle.map(({ aisle, items }) => (
              <div key={aisle.id} className="mb-4">
                <div className="flex items-center gap-2.5 py-2">
                  <span className="text-[18px]">{aisle.emoji}</span>
                  <h3 className="m-0 font-serif font-medium tracking-[-0.01em] text-[15px]">
                    {aisle.name}
                  </h3>
                </div>
                <div className="flex flex-col">
                  {items.map((extra) => (
                    <div
                      key={extra.id}
                      className="flex items-center gap-3 px-1 py-3 border-b border-[rgba(28,26,22,0.05)]"
                    >
                      <span
                        className={cn(
                          'flex-1 text-base',
                          extra.checked && 'text-[var(--muted)] line-through'
                        )}
                      >
                        {extra.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => cart.removeExtra(extra.id as CartExtraId)}
                        className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg border-0 bg-transparent text-[var(--muted)] hover:text-danger hover:bg-[rgba(220,38,38,0.06)] cursor-pointer transition-colors"
                        aria-label={`Supprimer ${extra.name}`}
                      >
                        <TrashIcon size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Container>
    </div>
  );
}
