import { apiRequest } from "@/shared/http";
import type { Bin, BinDto, BinInput, Warehouse, WarehouseDto, WarehouseInput } from "./types";

function toWarehouse(d: WarehouseDto): Warehouse {
  return {
    id: d.id, code: d.code, name: d.name, kind: d.kind,
    description: d.description ?? "", isActive: d.is_active, binCount: d.bin_count,
  };
}

function toBin(d: BinDto): Bin {
  return { id: d.id, warehouseId: d.warehouse_id, code: d.code, description: d.description ?? "", isActive: d.is_active };
}

function warehouseBody(i: WarehouseInput) {
  return { code: i.code, name: i.name, kind: i.kind, description: i.description || null, is_active: i.isActive };
}

function binBody(i: BinInput) {
  return { code: i.code, description: i.description || null, is_active: i.isActive };
}

export async function listWarehouses(): Promise<Warehouse[]> {
  return (await apiRequest<WarehouseDto[]>("GET", "/warehouses")).map(toWarehouse);
}

export async function createWarehouse(input: WarehouseInput): Promise<Warehouse> {
  return toWarehouse(await apiRequest<WarehouseDto>("POST", "/warehouses", warehouseBody(input)));
}

export async function updateWarehouse(id: number, input: WarehouseInput): Promise<Warehouse> {
  return toWarehouse(await apiRequest<WarehouseDto>("PUT", `/warehouses/${id}`, warehouseBody(input)));
}

export async function deleteWarehouse(id: number): Promise<void> {
  await apiRequest<void>("DELETE", `/warehouses/${id}`);
}

export async function listBins(warehouseId: number): Promise<Bin[]> {
  return (await apiRequest<BinDto[]>("GET", `/warehouses/${warehouseId}/bins`)).map(toBin);
}

export async function createBin(warehouseId: number, input: BinInput): Promise<Bin> {
  return toBin(await apiRequest<BinDto>("POST", `/warehouses/${warehouseId}/bins`, binBody(input)));
}

export async function updateBin(warehouseId: number, binId: number, input: BinInput): Promise<Bin> {
  return toBin(await apiRequest<BinDto>("PUT", `/warehouses/${warehouseId}/bins/${binId}`, binBody(input)));
}

export async function deleteBin(warehouseId: number, binId: number): Promise<void> {
  await apiRequest<void>("DELETE", `/warehouses/${warehouseId}/bins/${binId}`);
}
