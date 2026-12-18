export interface FormulaProductDto {
  id: number;
  sku: string;
  name: string;
  unit: string;
  product_type: "substrate_material" | "spawn_supply";
}

export interface FormulaItemDto {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  quantity: string | number;
  position: number;
}

export interface SubstrateFormulaDto {
  id: number;
  name: string;
  base_bag_count: number;
  items: FormulaItemDto[];
}

export interface FormulaProduct {
  id: number;
  sku: string;
  name: string;
  unit: string;
  productType: "substrate_material" | "spawn_supply";
}

export interface FormulaItem {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  position: number;
}

export interface SubstrateFormula {
  id: number;
  name: string;
  baseBagCount: number;
  items: FormulaItem[];
}

export interface FormulaItemInput {
  productId: number;
  quantity: number;
}

export interface SubstrateFormulaInput {
  name: string;
  baseBagCount: number;
  items: FormulaItemInput[];
}

export type ActionResult = { ok: true } | { ok: false; error: string };
