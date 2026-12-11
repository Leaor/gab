/** Demolition services a business can offer. Keys are stable identifiers stored in the database. */
export const SERVICE_CATEGORIES = ["structural", "interior", "specialty", "site"] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export interface ServiceDefinition {
  key: string;
  name: string;
  category: ServiceCategory;
  /** URL segment of the service page on a business website. */
  slug: string;
  summary: string;
}

export const SERVICE_CATALOG = [
  {
    key: "residential_demolition",
    name: "Residential demolition",
    category: "structural",
    slug: "residential-demolition",
    summary: "Full or partial teardown of houses and other residential structures.",
  },
  {
    key: "commercial_demolition",
    name: "Commercial demolition",
    category: "structural",
    slug: "commercial-demolition",
    summary: "Demolition of commercial, retail and light industrial buildings.",
  },
  {
    key: "interior_demolition",
    name: "Interior demolition",
    category: "interior",
    slug: "interior-demolition",
    summary: "Strip-outs and gutting of interiors ahead of renovation.",
  },
  {
    key: "selective_demolition",
    name: "Selective demolition",
    category: "interior",
    slug: "selective-demolition",
    summary: "Removal of specific walls, floors or systems while the rest stays in use.",
  },
  {
    key: "kitchen_demolition",
    name: "Kitchen demolition",
    category: "interior",
    slug: "kitchen-demolition",
    summary: "Removal of cabinets, counters, flooring and fixtures before a kitchen remodel.",
  },
  {
    key: "bathroom_demolition",
    name: "Bathroom demolition",
    category: "interior",
    slug: "bathroom-demolition",
    summary: "Removal of tile, tubs, vanities and fixtures before a bathroom remodel.",
  },
  {
    key: "concrete_removal",
    name: "Concrete removal",
    category: "specialty",
    slug: "concrete-removal",
    summary: "Breaking and hauling driveways, slabs, patios, walkways and foundations.",
  },
  {
    key: "garage_demolition",
    name: "Garage demolition",
    category: "specialty",
    slug: "garage-demolition",
    summary: "Teardown and removal of attached or detached garages.",
  },
  {
    key: "shed_demolition",
    name: "Shed demolition",
    category: "specialty",
    slug: "shed-demolition",
    summary: "Teardown and removal of sheds and small outbuildings.",
  },
  {
    key: "site_preparation",
    name: "Site preparation",
    category: "site",
    slug: "site-preparation",
    summary: "Clearing, grading and debris removal to ready a site for construction.",
  },
] as const satisfies readonly ServiceDefinition[];

export type ServiceKey = (typeof SERVICE_CATALOG)[number]["key"];

export const SERVICE_KEYS = SERVICE_CATALOG.map((service) => service.key) as ServiceKey[];

export function getService(key: string): ServiceDefinition | undefined {
  return SERVICE_CATALOG.find((service) => service.key === key);
}

export function isServiceKey(value: unknown): value is ServiceKey {
  return typeof value === "string" && SERVICE_KEYS.includes(value as ServiceKey);
}
