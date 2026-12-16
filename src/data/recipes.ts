// Recipes, ingredients, tags, recipe photos and the partner lookup (docs/SPEC.md §5, §9.4).
// RLS limits recipe rows to mine plus a sharing partner's; partners never write.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  KEY_NUTRIENTS,
  emptyNutrients,
  parseNutrients,
  parseServingNutrients,
  perServing,
  providerOfRef,
  recipeTotals,
  type KeyNutrient,
  type ServingNutrients,
} from '@/domain/nutrition/macros';
import type { Nutrients, ProviderId } from '@/domain/nutrition/types';

import { useSession } from './auth';
import type { Json, TablesInsert } from './database.types';
import { getSupabase } from './supabase';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type TagKind = 'meal' | 'cuisine' | 'diet' | 'other';
export const TAG_KINDS: readonly TagKind[] = ['meal', 'cuisine', 'diet', 'other'];

export interface Tag {
  id: string;
  owner_id: string | null;
  name: string;
  kind: TagKind;
}

export interface RecipeIngredient {
  id: string;
  position: number;
  food_ref: string | null;
  name: string;
  qty: number | null;
  unit: string | null;
  grams: number | null;
  /** Nutrients per 100 g (from the food, or entered manually); null when unlinked. */
  nutrients: Nutrients | null;
  /** True when `nutrients` were entered by hand. */
  manual: boolean;
}

export interface RecipeSummary {
  id: string;
  owner_id: string;
  title: string;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  image_url: string | null;
  tags: string[];
  meal_types: MealType[];
  nutrients: ServingNutrients | null;
  manual_override: boolean;
}

export interface Recipe extends RecipeSummary {
  instructions: string | null;
  ingredients: RecipeIngredient[];
}

export interface Partner {
  id: string;
  username: string | null;
  display_name: string | null;
  share_recipes: boolean;
  /** The partner shares their cycle (only readable while they also track it). */
  share_cycle: boolean;
  cycle_tracking: boolean;
}

export type OwnerFilter = 'mine' | 'partner' | 'both';

export interface RecipeFilters {
  owner?: OwnerFilter;
  /** Recipes carrying every one of these tags. */
  tags?: readonly string[];
  /** Recipes with any of these meal types. */
  mealTypes?: readonly MealType[];
  search?: string;
}

export const recipeKeys = {
  all: ['recipes'] as const,
  list: (uid: string | undefined, f: RecipeFilters) =>
    [
      'recipes',
      'list',
      uid,
      f.owner ?? 'both',
      [...(f.tags ?? [])].sort().join(','),
      [...(f.mealTypes ?? [])].sort().join(','),
      (f.search ?? '').trim().toLowerCase(),
    ] as const,
  detail: (id: string | undefined) => ['recipes', 'detail', id] as const,
  tags: (uid: string | undefined) => ['tags', uid] as const,
  partner: (uid: string | undefined) => ['partner', uid] as const,
};

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

/** Total minutes (prep + cook), or null when neither is known. */
export function totalMinutes(r: Pick<RecipeSummary, 'prep_min' | 'cook_min'>): number | null {
  if (r.prep_min == null && r.cook_min == null) return null;
  return (r.prep_min ?? 0) + (r.cook_min ?? 0);
}

function mealTypesOf(value: readonly string[] | null | undefined): MealType[] {
  return (value ?? []).filter((m): m is MealType => (MEAL_TYPES as readonly string[]).includes(m));
}

interface RecipeRowLike {
  id: string;
  owner_id: string;
  title: string;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  image_url: string | null;
  tags: string[] | null;
  meal_types: string[] | null;
  nutrients_per_serving: Json | null;
  manual_override: boolean;
}

export function toRecipeSummary(row: RecipeRowLike): RecipeSummary {
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: row.title,
    servings: Number(row.servings),
    prep_min: row.prep_min,
    cook_min: row.cook_min,
    image_url: row.image_url,
    tags: row.tags ?? [],
    meal_types: mealTypesOf(row.meal_types),
    nutrients: parseServingNutrients(row.nutrients_per_serving),
    manual_override: row.manual_override,
  };
}

interface IngredientRowLike {
  id: string;
  position: number;
  food_ref: string | null;
  name: string;
  qty: number | null;
  unit: string | null;
  grams: number | null;
  nutrients: Json | null;
}

export function toRecipeIngredient(row: IngredientRowLike): RecipeIngredient {
  const raw = row.nutrients;
  const manual =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw) && raw.manual === true;
  return {
    id: row.id,
    position: row.position,
    food_ref: row.food_ref,
    name: row.name,
    qty: row.qty == null ? null : Number(row.qty),
    unit: row.unit,
    grams: row.grams == null ? null : Number(row.grams),
    nutrients: parseNutrients(raw),
    manual,
  };
}

// ---------------------------------------------------------------------------
// Save payload (pure; tested)
// ---------------------------------------------------------------------------

export interface IngredientDraft {
  food_ref: string | null;
  name: string;
  qty: number | null;
  unit: string | null;
  grams: number | null;
  /** Per 100 g. */
  nutrients: Nutrients | null;
  manual: boolean;
}

export interface RecipeDraft {
  id?: string;
  title: string;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  instructions: string | null;
  image_url: string | null;
  tags: string[];
  meal_types: MealType[];
  manual_override: boolean;
  /** Per-serving values used when `manual_override` is on. */
  manual_nutrients: Partial<Record<KeyNutrient, number | null>> | null;
  ingredients: IngredientDraft[];
}

export type RecipeRowPayload = Omit<TablesInsert<'recipes'>, 'id' | 'owner_id'>;
export type IngredientRowPayload = Omit<TablesInsert<'recipe_ingredients'>, 'recipe_id'>;

export interface SavePayload {
  recipe: RecipeRowPayload;
  ingredients: IngredientRowPayload[];
}

function nutrientsJson(n: Nutrients | ServingNutrients, extra?: Record<string, Json>): Json {
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(n)) out[k] = v as Json;
  return { ...out, ...extra };
}

/** Per-serving nutrients to store: computed from ingredients, or the manual override. */
export function computeServingNutrients(draft: RecipeDraft): ServingNutrients | null {
  if (draft.manual_override) {
    const n = emptyNutrients();
    for (const k of KEY_NUTRIENTS) {
      const v = draft.manual_nutrients?.[k];
      n[k] = v != null && Number.isFinite(v) && v >= 0 ? v : null;
    }
    return { ...n, coverage: 1, sources: [] };
  }
  const named = draft.ingredients.filter((i) => i.name.trim() !== '');
  const { totals, coverage } = recipeTotals(
    named.map((i) => ({ grams: i.grams, per100g: i.nutrients })),
  );
  if (!Object.values(totals).some((v) => v !== null)) return null;
  const sources: ProviderId[] = [];
  for (const i of named) {
    const p = i.manual || !i.nutrients ? null : providerOfRef(i.food_ref);
    if (p && !sources.includes(p)) sources.push(p);
  }
  return { ...perServing(totals, draft.servings), coverage, sources };
}

const clean = (s: string | null | undefined) => {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
};

/** Maps an editor draft to the rows written by useSaveRecipe. */
export function buildSavePayload(draft: RecipeDraft): SavePayload {
  const serving = computeServingNutrients(draft);
  const ingredients = draft.ingredients
    .filter((i) => i.name.trim() !== '')
    .map((i, position): IngredientRowPayload => ({
      position,
      food_ref: i.food_ref,
      name: i.name.trim(),
      qty: i.qty,
      unit: i.unit,
      grams: i.grams,
      nutrients: i.nutrients
        ? nutrientsJson(i.nutrients, i.manual ? { manual: true } : undefined)
        : null,
    }));
  return {
    recipe: {
      title: draft.title.trim(),
      servings: draft.servings,
      prep_min: draft.prep_min,
      cook_min: draft.cook_min,
      instructions: clean(draft.instructions),
      image_url: draft.image_url,
      tags: [...new Set(draft.tags)],
      meal_types: [...new Set(draft.meal_types)],
      manual_override: draft.manual_override,
      nutrients_per_serving: serving ? nutrientsJson(serving) : null,
    },
    ingredients,
  };
}

/** Editor draft for an existing recipe. */
export function draftFromRecipe(r: Recipe): RecipeDraft {
  const manual: Partial<Record<KeyNutrient, number | null>> = {};
  for (const k of KEY_NUTRIENTS) manual[k] = r.nutrients?.[k] ?? null;
  return {
    id: r.id,
    title: r.title,
    servings: r.servings,
    prep_min: r.prep_min,
    cook_min: r.cook_min,
    instructions: r.instructions,
    image_url: r.image_url,
    tags: r.tags,
    meal_types: r.meal_types,
    manual_override: r.manual_override,
    manual_nutrients: r.manual_override ? manual : null,
    ingredients: r.ingredients.map((i) => ({
      food_ref: i.food_ref,
      name: i.name,
      qty: i.qty,
      unit: i.unit,
      grams: i.grams,
      nutrients: i.nutrients,
      manual: i.manual,
    })),
  };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const SUMMARY_COLUMNS =
  'id, owner_id, title, servings, prep_min, cook_min, image_url, tags, meal_types, nutrients_per_serving, manual_override';

/** `%`, `_` and `\` are literal in a search, not wildcards. */
function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function useRecipes(filters: RecipeFilters = {}) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: recipeKeys.list(uid, filters),
    enabled: !!uid,
    queryFn: async (): Promise<RecipeSummary[]> => {
      let q = getSupabase().from('recipes').select(SUMMARY_COLUMNS);
      if (filters.owner === 'mine') q = q.eq('owner_id', uid!);
      if (filters.owner === 'partner') q = q.neq('owner_id', uid!);
      if (filters.tags?.length) q = q.contains('tags', [...filters.tags]);
      if (filters.mealTypes?.length) q = q.overlaps('meal_types', [...filters.mealTypes]);
      const search = filters.search?.trim();
      if (search) q = q.ilike('title', `%${escapeLike(search)}%`);
      const { data, error } = await q.order('updated_at', { ascending: false }).limit(200);
      if (error) throw new Error(error.message);
      return data.map(toRecipeSummary);
    },
  });
}

export async function fetchRecipe(id: string): Promise<Recipe | null> {
  const { data, error } = await getSupabase()
    .from('recipes')
    .select(`${SUMMARY_COLUMNS}, instructions, recipe_ingredients(*)`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const ingredients = (data.recipe_ingredients ?? [])
    .map(toRecipeIngredient)
    .sort((a, b) => a.position - b.position);
  return { ...toRecipeSummary(data), instructions: data.instructions, ingredients };
}

export function useRecipe(id: string | undefined) {
  const { session } = useSession();
  return useQuery({
    queryKey: recipeKeys.detail(id),
    enabled: !!id && !!session,
    queryFn: () => fetchRecipe(id!),
  });
}

/** Inserts or updates the recipe, then replaces its ingredients. Returns the recipe id. */
export async function saveRecipe(draft: RecipeDraft): Promise<string> {
  const supabase = getSupabase();
  const { recipe, ingredients } = buildSavePayload(draft);
  let id = draft.id;
  if (id) {
    const { error } = await supabase.from('recipes').update(recipe).eq('id', id);
    if (error) throw new Error(error.message);
    const del = await supabase.from('recipe_ingredients').delete().eq('recipe_id', id);
    if (del.error) throw new Error(del.error.message);
  } else {
    const { data, error } = await supabase.from('recipes').insert(recipe).select('id').single();
    if (error) throw new Error(error.message);
    id = data.id;
  }
  if (ingredients.length > 0) {
    const recipeId = id;
    const { error } = await supabase
      .from('recipe_ingredients')
      .insert(ingredients.map((i) => ({ ...i, recipe_id: recipeId })));
    if (error) throw new Error(error.message);
  }
  return id;
}

export function useSaveRecipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveRecipe,
    onSuccess: (id) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recipes', 'list'] }),
        queryClient.invalidateQueries({ queryKey: recipeKeys.detail(id) }),
      ]),
  });
}

export function useDeleteRecipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (recipe: Pick<RecipeSummary, 'id' | 'image_url'>) => {
      const { error } = await getSupabase().from('recipes').delete().eq('id', recipe.id);
      if (error) throw new Error(error.message);
      const path = recipeImagePath(recipe.image_url);
      // Best effort: an orphaned photo is harmless.
      if (path) await getSupabase().storage.from(RECIPE_IMAGES_BUCKET).remove([path]);
      return recipe.id;
    },
    onSuccess: (id) => {
      queryClient.removeQueries({ queryKey: recipeKeys.detail(id) });
      return queryClient.invalidateQueries({ queryKey: ['recipes', 'list'] });
    },
  });
}

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

function tagKindOf(kind: string): TagKind {
  return (TAG_KINDS as readonly string[]).includes(kind) ? (kind as TagKind) : 'other';
}

/** Preset tags, mine, and the sharing partner's (RLS), sorted by name. */
export function useTags() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: recipeKeys.tags(uid),
    enabled: !!uid,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Tag[]> => {
      const { data, error } = await getSupabase()
        .from('tags')
        .select('id, owner_id, name, kind')
        .order('name');
      if (error) throw new Error(error.message);
      return data.map((t) => ({ ...t, kind: tagKindOf(t.kind) }));
    },
  });
}

/** Tag names are stored trimmed, lowercase, with spaces as hyphens ("Meal Prep" → "meal-prep"). */
export function normaliseTagName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

export function useCreateTag() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: async ({ name, kind = 'other' }: { name: string; kind?: TagKind }) => {
      const n = normaliseTagName(name);
      if (n.length < 1 || n.length > 40) throw new Error('Tags are 1–40 characters.');
      const { data, error } = await getSupabase()
        .from('tags')
        .insert({ name: n, kind })
        .select('id, owner_id, name, kind')
        .single();
      if (error) {
        if (error.code === '23505') throw new Error('You already have that tag.');
        throw new Error(error.message);
      }
      return { ...data, kind: tagKindOf(data.kind) } as Tag;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recipeKeys.tags(uid) }),
  });
}

// ---------------------------------------------------------------------------
// Partner
// ---------------------------------------------------------------------------

/** The active partner (get_partner RPC), or null when unlinked. */
export function usePartner() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: recipeKeys.partner(uid),
    enabled: !!uid,
    staleTime: 60_000,
    queryFn: async (): Promise<Partner | null> => {
      const { data, error } = await getSupabase().rpc('get_partner');
      if (error) throw new Error(error.message);
      const row = data?.[0];
      if (!row) return null;
      return {
        id: row.id,
        username: row.username,
        display_name: row.display_name,
        share_recipes: row.share_recipes,
        share_cycle: row.share_cycle,
        cycle_tracking: row.cycle_tracking,
      };
    },
  });
}

// ---------------------------------------------------------------------------
// Photos (bucket recipe-images, paths <uid>/<uuid>.<ext>)
// ---------------------------------------------------------------------------

export const RECIPE_IMAGES_BUCKET = 'recipe-images';

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

function randomUuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Storage path of a recipe photo stored as a public URL in our bucket, else null. */
export function recipeImagePath(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${RECIPE_IMAGES_BUCKET}/`;
  const i = url.indexOf(marker);
  return i < 0 ? null : decodeURIComponent(url.slice(i + marker.length));
}

/** Uploads a picked image (file://, blob: or data: URI) and returns its public URL. */
export async function uploadRecipeImage(
  uid: string,
  uri: string,
  mimeType?: string | null,
): Promise<string> {
  const res = await fetch(uri);
  const body = await res.arrayBuffer();
  const type = mimeType || res.headers.get('content-type') || 'image/jpeg';
  const ext = EXT_BY_MIME[type] ?? 'jpg';
  const path = `${uid}/${randomUuid()}.${ext}`;
  const storage = getSupabase().storage.from(RECIPE_IMAGES_BUCKET);
  const { error } = await storage.upload(path, body, { contentType: type, upsert: false });
  if (error) throw new Error(error.message);
  return storage.getPublicUrl(path).data.publicUrl;
}

export function useUploadRecipeImage() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: ({ uri, mimeType }: { uri: string; mimeType?: string | null }) => {
      if (!uid) throw new Error('Not signed in.');
      return uploadRecipeImage(uid, uri, mimeType);
    },
  });
}
