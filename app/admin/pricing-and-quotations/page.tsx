type DrawerRail = "undermount" | "push" | "standard" | "wood_slide";

const DRAWER_RAIL_PRICES: Record<DrawerRail, { label: string; price: number }> = {
  undermount: { label: "Undermount drawer rail pairs", price: 230 },
  push: { label: "Push-to-open drawer rail pairs", price: 60 },
  standard: { label: "Normal drawer rail pairs", price: 50 },
  wood_slide: { label: "Cabinet / wood slides", price: 1500 },
};

// Shared wood-work config on Cabinet (used by Kitchen & Wardrobe)
type Cabinet = {
  id: string;
  name: string;
  type: CabinetType;
  wallId: string;
  width: number;
  height: number;
  depth: number;
  quantity: number;
  doors: number;
  glassDoors: number;
  hingesPerDoor: number; // default: 2
  drawers: number;
  shelves: number;
  // Wardrobe-specific options
  isLoft?: boolean;
  hasInternalDrawers?: boolean;
  hasTopLuggageShelf?: boolean; // locked 50cm space at top
  hangerCount?: number; // uses internal width of wardrobe box
  materialId: string;
  doorMaterialId: string;
  backMaterialId: string;
  drawerRail: DrawerRail;
  aluminiumCorners: number;
  colour: string;
  isRemaining?: boolean;
};

type TvUnitConfig = {
  wallId: string;
  wallHeight: number;
  tallUnits: Array<{
    id: string;
    width: number;
    height: number;
    depth: number;
    doors: number;
    hasGlass: boolean;
    quantity: number;
  }>;
  consoleDivisions: Array<{
    id: string;
    width: number;
    height: number;
    depth: number;
    drawers: number;
    drawerRail: DrawerRail;
    hasGlass: boolean;
    quantity: number;
  }>;
  claddingType: "none" | "fluted_pvc" | "full_wood";
  claddingWidth: number; // cm
  claddingHeight: number; // cm
  flutedPanelPrice: number; // default 95 (editable to 100)
  hasBackdrop: boolean;
  backdropWidth: number;
  backdropHeight: number;
  floatingShelves: Array<{
    id: string;
    width: number;
    depth: number;
    thickness: "single_18mm" | "double_18mm";
    quantity: number;
  }>;
  includeStoneWorktop: boolean;
};

type BedConfig = {
  frameWidth: number; // cm
  frameLength: number; // cm
  frameHeight: number; // cm
  headboardWidth: number; // cm
  headboardHeight: number; // cm (double 18mm thickness)
  bedsideDrawers: Array<{
    id: string;
    width: number;
    depth: number;
    height: number;
    drawerCount: number;
    drawerRail: DrawerRail;
    quantity: number;
  }>;
  claddingType: "none" | "fluted_pvc" | "full_wood";
  claddingWidth: number;
  claddingHeight: number;
  flutedPanelPrice: number;
};

type DecorationItem = {
  id: string;
  room: "Living Room" | "Bedroom" | "Kitchen Decor" | "Bathroom" | "Other";
  name: string;
  quantity: number;
  unitPrice: number;
};