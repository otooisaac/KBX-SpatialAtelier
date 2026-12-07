"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import {
  generateInternalCostingPdf,
  generateCustomerQuotationPdf,
  type KBXQuotationData,
  type KBXQuotationLine,
} from "@/lib/kbx-quotation-pdf";

type ItemType = "material" | "hardware" | "processing" | "accessory";
type CabinetType = "BC" | "DC" | "UC" | "TC";

type CatalogueItem = {
  id: string;
  material_name: string;
  category: string;
  item_type: ItemType;
  unit: string;
  dimensions?: string;
  thickness?: string;
  colour?: string;
  unit_price: number;
  description?: string;
  image_path?: string;
  is_active: boolean;
};

type Division = {
  id: string;
  type: CabinetType;
  width: number;
  quantity: number;
  height: number;
  depth: number;
  doors: number;
  drawers: number;
  shelves: number;
  glassDoors: number;
};

type WallRun = {
  id: string;
  name: string;
  length: string;
  divisions: Division[];
};

type QuoteLine = {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  group: string;
  dimensions?: string;
};

type SavedQuote = {
  id: string;
  number: string;
  date: string;
  client: string;
  project: string;
  total: number;
  status: string;
  lines: QuoteLine[];
  phone: string;
  email: string;
  location: string;
  projectType?: string;
  preparedBy?: string;
  mainProjectCost?: number;
  markup?: number;
  discount?: number;
  accessoryTotal?: number;
  labourTotal?: number;
  transportTotal?: number;
  notes?: string;
};

const RED = "#910B0A";
const CATALOGUE_KEY = "kbxPricingCatalogue";
const QUOTATIONS_KEY = "kbxSavedQuotations";