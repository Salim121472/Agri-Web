-- CreateEnum
CREATE TYPE "CategoryStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "status" "CategoryStatus" NOT NULL DEFAULT 'ACTIVE',
    "parentId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_key" ON "Category"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE INDEX "Category_parentId_sortOrder_idx" ON "Category"("parentId", "sortOrder");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Suggested categories from the project specification (Module 3). They can be renamed, reordered or deactivated.
INSERT INTO "Category" ("id", "name", "slug", "group", "sortOrder", "updatedAt") VALUES
    (gen_random_uuid()::text, 'Insecticides', 'insecticides', 'Crop protection', 1, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Herbicides', 'herbicides', 'Crop protection', 2, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Fungicides', 'fungicides', 'Crop protection', 3, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Pesticides', 'pesticides', 'Crop protection', 4, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Fertilizers', 'fertilizers', 'Nutrition', 5, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Micronutrients', 'micronutrients', 'Nutrition', 6, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Plant Growth Regulators', 'plant-growth-regulators', 'Nutrition', 7, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Seeds', 'seeds', 'Seed products', 8, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Sprays & Equipment', 'sprays-equipment', 'Equipment', 9, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Other', 'other', 'Other', 10, CURRENT_TIMESTAMP);