import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Boxes, ClipboardList, Plus, Trash2, Truck, Utensils, X } from 'lucide-react';
import { formatRs } from '../../lib/pricing';
import {
  adjustIngredientStock,
  deleteIngredient,
  deleteRecipe,
  deleteSupplier,
  recordPurchaseStockIn,
  saveIngredient,
  saveRecipe,
  saveSupplier,
} from '../../services/operationsService';
import { BottomSheetModal, CountUpNumber } from '../shared/MotionPrimitives';
import type {
  Ingredient,
  MenuItem,
  PurchaseRecord,
  Recipe,
  RecipeIngredient,
  StockMovement,
  StockUnit,
  Supplier,
  UserProfile,
} from '../../types/models';

interface InventoryModuleProps {
  restaurantId: string;
  actor: UserProfile;
  menuItems: MenuItem[];
  ingredients: Ingredient[];
  suppliers: Supplier[];
  purchases: PurchaseRecord[];
  recipes: Recipe[];
  stockMovements: StockMovement[];
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

type InventoryTab = 'ingredients' | 'recipes' | 'suppliers' | 'ledger';

export const InventoryModule: React.FC<InventoryModuleProps> = ({
  restaurantId,
  actor,
  menuItems,
  ingredients,
  suppliers,
  purchases,
  recipes,
  stockMovements,
  onFlash,
  onError,
}) => {
  const [tab, setTab] = useState<InventoryTab>('ingredients');
  const [busy, setBusy] = useState(false);

  // Add ingredient state
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState<StockUnit>('kg');
  const [ingStock, setIngStock] = useState('0');
  const [ingMinAlert, setIngMinAlert] = useState('5');
  const [ingCost, setIngCost] = useState('0');
  const [ingSupplierId, setIngSupplierId] = useState('');

  // Stock-in modal state
  const [stockInIng, setStockInIng] = useState<Ingredient | null>(null);
  const [stockInQty, setStockInQty] = useState('10');
  const [stockInCost, setStockInCost] = useState('0');
  const [stockInSupplierId, setStockInSupplierId] = useState('');
  const [stockInInvoice, setStockInInvoice] = useState('');

  // Wastage/Adjustment modal state
  const [adjustIng, setAdjustIng] = useState<Ingredient | null>(null);
  const [adjustType, setAdjustType] = useState<'wastage' | 'adjustment'>('wastage');
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustReason, setAdjustReason] = useState('');

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCategory, setSupCategory] = useState('Meat & Poultry');
  const [supNotes, setSupNotes] = useState('');

  // Recipe builder
  const [recipeMenuItemId, setRecipeMenuItemId] = useState(menuItems[0]?.id || '');
  const [recipeIngId, setRecipeIngId] = useState('');
  const [recipeQty, setRecipeQty] = useState('0.25');
  const [recipeDraftRows, setRecipeDraftRows] = useState<RecipeIngredient[]>([]);

  const lowStockCount = useMemo(
    () => ingredients.filter((i) => i.currentStock <= i.minStockAlert).length,
    [ingredients]
  );

  const inventoryValuation = useMemo(
    () =>
      Math.round(
        ingredients.reduce((sum, i) => sum + i.currentStock * i.costPerUnit, 0)
      ),
    [ingredients]
  );

  const supplierMap = useMemo(() => {
    const m = new Map<string, Supplier>();
    for (const s of suppliers) m.set(s.id, s);
    return m;
  }, [suppliers]);

  useEffect(() => {
    if (menuItems.length === 0) return;
    const valid = menuItems.some((m) => m.id === recipeMenuItemId);
    if (!valid) {
      setRecipeMenuItemId(menuItems[0].id);
    }
  }, [menuItems, recipeMenuItemId]);

  useEffect(() => {
    if (!recipeMenuItemId) {
      setRecipeDraftRows([]);
      return;
    }
    const existing = recipes.find((r) => r.menuItemId === recipeMenuItemId);
    setRecipeDraftRows(existing ? existing.ingredients : []);
  }, [recipeMenuItemId, recipes]);

  useEffect(() => {
    if (ingredients.length > 0 && !ingredients.some((i) => i.id === recipeIngId)) {
      setRecipeIngId(ingredients[0].id);
    }
  }, [ingredients, recipeIngId]);

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingName.trim() || busy) return;
    setBusy(true);
    try {
      await saveIngredient({
        restaurantId,
        name: ingName,
        unit: ingUnit,
        currentStock: Number(ingStock) || 0,
        minStockAlert: Number(ingMinAlert) || 0,
        costPerUnit: Number(ingCost) || 0,
        supplierId: ingSupplierId || undefined,
      });
      setIngName('');
      setIngStock('0');
      setIngMinAlert('5');
      setIngCost('0');
      onFlash('Ingredient added.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save ingredient.');
    } finally {
      setBusy(false);
    }
  };

  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockInIng || busy) return;
    setBusy(true);
    try {
      const sup = stockInSupplierId ? supplierMap.get(stockInSupplierId) : undefined;
      await recordPurchaseStockIn({
        restaurantId,
        ingredientId: stockInIng.id,
        supplierId: sup?.id,
        supplierName: sup?.name,
        qty: Number(stockInQty),
        unitCost: Number(stockInCost),
        invoiceRef: stockInInvoice,
        actor,
      });
      setStockInIng(null);
      setStockInInvoice('');
      onFlash(`Stock added to ${stockInIng.name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Stock-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustIng || busy) return;
    const rawQty = Number(adjustQty);
    if (!Number.isFinite(rawQty) || rawQty === 0) return;
    setBusy(true);
    try {
      const signedDelta = adjustType === 'wastage' ? -Math.abs(rawQty) : rawQty;
      await adjustIngredientStock({
        restaurantId,
        ingredientId: adjustIng.id,
        qtyDelta: signedDelta,
        type: adjustType,
        reason: adjustReason,
        actor,
      });
      setAdjustIng(null);
      setAdjustReason('');
      onFlash(`Updated ${adjustIng.name} stock.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Adjustment failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim() || busy) return;
    setBusy(true);
    try {
      await saveSupplier({
        restaurantId,
        name: supName,
        phone: supPhone,
        category: supCategory,
        notes: supNotes,
      });
      setSupName('');
      setSupPhone('');
      setSupNotes('');
      onFlash('Supplier saved.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save supplier.');
    } finally {
      setBusy(false);
    }
  };

  const loadRecipeForDish = (menuId: string) => {
    setRecipeMenuItemId(menuId);
    const existing = recipes.find((r) => r.menuItemId === menuId);
    setRecipeDraftRows(existing ? existing.ingredients : []);
  };

  const handleAddRecipeRow = () => {
    const ing = ingredients.find((i) => i.id === (recipeIngId || ingredients[0]?.id));
    const qty = Number(recipeQty);
    if (!ing || !Number.isFinite(qty) || qty <= 0) return;
    setRecipeDraftRows((prev) => {
      const filtered = prev.filter((r) => r.ingredientId !== ing.id);
      return [
        ...filtered,
        {
          ingredientId: ing.id,
          ingredientName: ing.name,
          unit: ing.unit,
          qtyPerServing: Math.round(qty * 1000) / 1000,
        },
      ];
    });
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    const dish = menuItems.find((m) => m.id === (recipeMenuItemId || menuItems[0]?.id));
    if (!dish || busy) return;
    setBusy(true);
    try {
      await saveRecipe({
        restaurantId,
        menuItemId: dish.id,
        menuItemName: dish.nameEn,
        ingredients: recipeDraftRows,
      });
      onFlash(`Recipe saved for ${dish.nameEn}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save recipe.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
        <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
          <div className="text-xs text-muted">Raw Ingredients</div>
          <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
            <CountUpNumber value={ingredients.length} />
          </div>
        </div>
        <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
          <div className="text-xs text-muted flex items-center gap-1">
            <AlertTriangle className="w-4 h-4 text-tomato shrink-0" />
            Low-Stock Alerts
          </div>
          <div
            className={`font-display text-2xl font-semibold tabular-nums mt-1 ${
              lowStockCount > 0 ? 'text-tomato' : 'text-forest dark:text-kiwi'
            }`}
          >
            <CountUpNumber value={lowStockCount} />
          </div>
        </div>
        <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
          <div className="text-xs text-muted">Stock Valuation</div>
          <div className="font-display text-2xl font-semibold text-carrot tabular-nums mt-1">
            <CountUpNumber value={inventoryValuation} formatter={formatRs} />
          </div>
        </div>
      </section>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['ingredients', 'Ingredients & Stock', Boxes],
            ['recipes', 'Dish Recipes (BOM)', Utensils],
            ['suppliers', 'Suppliers & Purchases', Truck],
            ['ledger', 'Stock Ledger', ClipboardList],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`text-xs ${tab === key ? 'btn-primary' : 'btn-secondary'}`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: INGREDIENTS */}
      {tab === 'ingredients' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateIngredient}
            className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-ink">Add Raw Ingredient</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <label className="lg:col-span-2 space-y-1">
                <span className="block text-xs font-medium text-muted">Ingredient name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Boneless Chicken"
                  value={ingName}
                  onChange={(e) => setIngName(e.target.value)}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Unit</span>
                <select
                  value={ingUnit}
                  onChange={(e) => setIngUnit(e.target.value as StockUnit)}
                  className="input-field"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="ml">ml</option>
                  <option value="pcs">pcs</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Opening Stock</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={ingStock}
                  onChange={(e) => setIngStock(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Alert Level</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={ingMinAlert}
                  onChange={(e) => setIngMinAlert(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Cost / unit (Rs)</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={ingCost}
                  onChange={(e) => setIngCost(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                aria-label="Default supplier"
                value={ingSupplierId}
                onChange={(e) => setIngSupplierId(e.target.value)}
                className="input-field sm:w-64 text-xs"
              >
                <option value="">Optional default supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
              <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto text-xs">
                <Plus className="w-4 h-4" />
                Add ingredient
              </button>
            </div>
          </form>

          <section className="bg-card border border-hairline rounded-[6px] divide-y divide-hairline">
            {ingredients.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No raw ingredients added yet. Add ingredients above to track stock and recipe deductions.
              </div>
            ) : (
              ingredients.map((ing) => {
                const isLow = ing.currentStock <= ing.minStockAlert;
                return (
                  <div
                    key={ing.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink">{ing.name}</span>
                        {isLow && (
                          <span className="px-2 py-0.5 rounded-[4px] text-xs font-semibold bg-tomato text-white">
                            Low stock
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted tabular-nums mt-0.5">
                        In stock: <strong>{ing.currentStock} {ing.unit}</strong> · Alert &le; {ing.minStockAlert} {ing.unit} · {formatRs(ing.costPerUnit)}/{ing.unit}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStockInIng(ing);
                          setStockInQty('10');
                          setStockInCost(String(ing.costPerUnit || 0));
                          setStockInSupplierId(ing.supplierId || '');
                        }}
                        className="btn-primary px-3 text-xs"
                      >
                        + Stock in
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustIng(ing);
                          setAdjustType('wastage');
                          setAdjustQty('1');
                        }}
                        className="btn-secondary px-3 text-xs"
                      >
                        Wastage / Adjust
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteIngredient(ing.id)
                            .then(() => onFlash(`Deleted ${ing.name}.`))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to delete ingredient.'))
                        }
                        aria-label={`Delete ${ing.name}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-tomato"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* TAB 2: RECIPES */}
      {tab === 'recipes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveRecipe}
            className="lg:col-span-6 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-ink">
              Dish Recipe Builder (Auto-Deduct on Kitchen Prep)
            </h3>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Menu Dish</span>
              <select
                value={recipeMenuItemId}
                onChange={(e) => loadRecipeForDish(e.target.value)}
                className="input-field"
              >
                {menuItems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nameEn}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <label className="sm:col-span-6 space-y-1">
                <span className="block text-xs font-medium text-muted">Ingredient</span>
                <select
                  value={recipeIngId || ingredients[0]?.id || ''}
                  onChange={(e) => setRecipeIngId(e.target.value)}
                  className="input-field"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-3 space-y-1">
                <span className="block text-xs font-medium text-muted">Qty / serving</span>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={recipeQty}
                  onChange={(e) => setRecipeQty(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  disabled={ingredients.length === 0}
                  onClick={handleAddRecipeRow}
                  className="btn-secondary w-full text-xs"
                >
                  Add line
                </button>
              </div>
            </div>

            {recipeDraftRows.length > 0 && (
              <ul className="divide-y divide-hairline border border-hairline rounded-[6px] bg-cream">
                {recipeDraftRows.map((row) => (
                  <li
                    key={row.ingredientId}
                    className="px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <span>
                      <strong>{row.ingredientName}</strong> — {row.qtyPerServing} {row.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRecipeDraftRows((prev) =>
                          prev.filter((r) => r.ingredientId !== row.ingredientId)
                        )
                      }
                      className="text-tomato hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="submit"
              disabled={busy || menuItems.length === 0}
              className="btn-primary w-full sm:w-auto text-xs"
            >
              Save dish recipe
            </button>
          </form>

          <section className="lg:col-span-6 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-ink">Configured Recipes</h3>
            {recipes.length === 0 ? (
              <p className="text-xs text-muted">
                No recipes configured yet. Link ingredients to dishes on the left.
              </p>
            ) : (
              <div className="divide-y divide-hairline">
                {recipes.map((rec) => (
                  <div key={rec.id} className="py-3 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-ink">{rec.menuItemName}</div>
                      <div className="text-muted mt-1">
                        {rec.ingredients
                          .map((i) => `${i.ingredientName}: ${i.qtyPerServing} ${i.unit}`)
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadRecipeForDish(rec.menuItemId)}
                        className="text-forest dark:text-kiwi underline underline-offset-4"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteRecipe(rec.id)
                            .then(() => onFlash(`Deleted recipe for ${rec.menuItemName}.`))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to delete recipe.'))
                        }
                        className="text-tomato hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: SUPPLIERS & PURCHASES */}
      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateSupplier}
            className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3"
          >
            <h3 className="font-display text-base font-semibold text-ink">Add Supplier</h3>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Supplier Name</span>
              <input
                type="text"
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="e.g. Lahore Fresh Meats"
                className="input-field"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Phone</span>
              <input
                type="tel"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="0300-1234567"
                className="input-field"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Category</span>
              <input
                type="text"
                value={supCategory}
                onChange={(e) => setSupCategory(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Notes</span>
              <input
                type="text"
                value={supNotes}
                onChange={(e) => setSupNotes(e.target.value)}
                className="input-field"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto text-xs">
              Save supplier
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-ink">
                Suppliers ({suppliers.length})
              </h3>
              {suppliers.length === 0 ? (
                <p className="text-xs text-muted">No suppliers saved yet.</p>
              ) : (
                <div className="divide-y divide-hairline text-xs">
                  {suppliers.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-ink">{s.name}</div>
                        <div className="text-muted">
                          {s.category} · {s.phone || 'No phone'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteSupplier(s.id)
                            .then(() => onFlash(`Removed supplier ${s.name}.`))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to remove supplier.'))
                        }
                        className="text-tomato hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-ink">
                Recent Purchases ({purchases.length})
              </h3>
              {purchases.length === 0 ? (
                <p className="text-xs text-muted">No stock-in purchases logged yet.</p>
              ) : (
                <div className="divide-y divide-hairline text-xs">
                  {purchases.slice(0, 20).map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 tabular-nums">
                      <div>
                        <div className="font-medium text-ink">
                          {p.qty} {p.unit} {p.ingredientName}
                        </div>
                        <div className="text-muted">
                          {p.supplierName || 'Direct'} {p.invoiceRef ? `· #${p.invoiceRef}` : ''} · by {p.createdBy}
                        </div>
                      </div>
                      <span className="font-semibold text-carrot">{formatRs(p.totalCost)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: STOCK LEDGER */}
      {tab === 'ledger' && (
        <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-ink">
            Stock Movement Ledger (Append-Only Audit)
          </h3>
          {stockMovements.length === 0 ? (
            <p className="text-xs text-muted">No stock movements recorded yet.</p>
          ) : (
            <div className="divide-y divide-hairline text-xs">
              {stockMovements.map((m) => (
                <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <div>
                    <div className="font-medium text-ink">
                      {m.ingredientName} ·{' '}
                      <span className="capitalize text-xs text-muted">{m.type.replace('_', ' ')}</span>
                    </div>
                    <div className="text-muted">
                      {m.reason} · by {m.actorName}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className={`font-semibold ${m.qtyDelta >= 0 ? 'text-forest dark:text-kiwi' : 'text-tomato'}`}>
                      {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta} {m.unit}
                    </div>
                    <div className="text-muted">
                      {m.previousStock} → {m.newStock} {m.unit}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Stock-In Modal */}
      <BottomSheetModal
        open={Boolean(stockInIng)}
        onClose={() => setStockInIng(null)}
        ariaLabel="Record Stock Purchase"
        maxWidthClass="sm:max-w-md"
      >
        {stockInIng && (
          <form onSubmit={handleStockInSubmit} className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h3 className="font-display text-lg font-semibold text-ink">
                Stock In · {stockInIng.name}
              </h3>
              <button
                type="button"
                onClick={() => setStockInIng(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Quantity ({stockInIng.unit})</span>
                <input
                  type="number"
                  step="0.01"
                  required
                  min={0.01}
                  value={stockInQty}
                  onChange={(e) => setStockInQty(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Unit Cost (Rs)</span>
                <input
                  type="number"
                  step="0.01"
                  required
                  min={0}
                  value={stockInCost}
                  onChange={(e) => setStockInCost(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Supplier (optional)</span>
              <select
                value={stockInSupplierId}
                onChange={(e) => setStockInSupplierId(e.target.value)}
                className="input-field"
              >
                <option value="">Direct market purchase</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Invoice / Bill #</span>
              <input
                type="text"
                placeholder="INV-104"
                value={stockInInvoice}
                onChange={(e) => setStockInInvoice(e.target.value)}
                className="input-field"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Saving...' : 'Confirm stock-in'}
            </button>
          </form>
        )}
      </BottomSheetModal>

      {/* Wastage / Manual Adjustment Modal */}
      <BottomSheetModal
        open={Boolean(adjustIng)}
        onClose={() => setAdjustIng(null)}
        ariaLabel="Adjust Stock"
        maxWidthClass="sm:max-w-md"
      >
        {adjustIng && (
          <form onSubmit={handleAdjustSubmit} className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h3 className="font-display text-lg font-semibold text-ink">
                Adjust · {adjustIng.name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustIng(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Type</span>
                <select
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value as 'wastage' | 'adjustment')}
                  className="input-field"
                >
                  <option value="wastage">Wastage (Deduct)</option>
                  <option value="adjustment">Audit Adjustment (+/-)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Qty ({adjustIng.unit})</span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Reason</span>
              <input
                type="text"
                required
                placeholder="e.g. Spoilage / Evening stock count"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="input-field"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Saving...' : 'Save stock adjustment'}
            </button>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
