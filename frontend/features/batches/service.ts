import { apiRequest } from "@/shared/http";
import type {
  FormulaProduct,
  FormulaProductDto,
  SubstrateFormula,
  SubstrateFormulaDto,
  SubstrateFormulaInput,
} from "./types";

function toFormula(dto: SubstrateFormulaDto): SubstrateFormula {
  return {
    id: dto.id,
    name: dto.name,
    baseBagCount: dto.base_bag_count,
    items: dto.items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      sku: item.sku,
      productName: item.product_name,
      unit: item.unit,
      quantity: Number(item.quantity),
      position: item.position,
    })),
  };
}

function formulaBody(input: SubstrateFormulaInput) {
  return {
    name: input.name,
    base_bag_count: input.baseBagCount,
    items: input.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
  };
}

export async function listFormulaProducts(): Promise<FormulaProduct[]> {
  return (await apiRequest<FormulaProductDto[]>("GET", "/batches/formula-products")).map((product) => ({
    id: product.id,
    sku: product.sku,
    name: product.name,
    unit: product.unit,
    productType: product.product_type,
  }));
}

export async function listSubstrateFormulas(): Promise<SubstrateFormula[]> {
  return (await apiRequest<SubstrateFormulaDto[]>("GET", "/batches/formulas")).map(toFormula);
}

export async function createSubstrateFormula(input: SubstrateFormulaInput): Promise<SubstrateFormula> {
  return toFormula(await apiRequest<SubstrateFormulaDto>("POST", "/batches/formulas", formulaBody(input)));
}

export async function updateSubstrateFormula(
  id: number,
  input: SubstrateFormulaInput,
): Promise<SubstrateFormula> {
  return toFormula(await apiRequest<SubstrateFormulaDto>("PUT", `/batches/formulas/${id}`, formulaBody(input)));
}

export async function deleteSubstrateFormula(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/batches/formulas/${id}`);
}
