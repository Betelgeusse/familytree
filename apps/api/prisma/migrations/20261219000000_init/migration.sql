-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "MemberRole" AS ENUM ('owner', 'admin', 'member');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('F', 'M', 'X');

-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('confirmed', 'pending', 'rejected');

-- CreateEnum
CREATE TYPE "UnionKind" AS ENUM ('married', 'partners', 'unknown');

-- CreateEnum
CREATE TYPE "UnionStatus" AS ENUM ('together', 'separated', 'widowed');

-- CreateEnum
CREATE TYPE "ChildKind" AS ENUM ('biological', 'adopted', 'step');

-- CreateEnum
CREATE TYPE "MemorialSymbol" AS ENUM ('candle', 'dove', 'flower', 'none');

-- CreateEnum
CREATE TYPE "RsvpStatus" AS ENUM ('yes', 'no', 'maybe');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('created', 'completed', 'refunded', 'failed');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "google_sub" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trees" (
    "id" TEXT NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "founders_union_id" TEXT,
    "invite_token" TEXT NOT NULL,
    "memorial_symbol" "MemorialSymbol" NOT NULL DEFAULT 'candle',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tree_members" (
    "tree_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "MemberRole" NOT NULL DEFAULT 'member',
    "person_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tree_members_pkey" PRIMARY KEY ("tree_id","user_id")
);

-- CreateTable
CREATE TABLE "persons" (
    "id" TEXT NOT NULL,
    "tree_id" TEXT NOT NULL,
    "given_names" TEXT NOT NULL,
    "surname_1" TEXT,
    "surname_2" TEXT,
    "nickname" TEXT,
    "sex" "Sex" NOT NULL,
    "birth_year" INTEGER,
    "is_living" BOOLEAN NOT NULL DEFAULT true,
    "passed_year" INTEGER,
    "memorial_note" TEXT,
    "photo_url" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'confirmed',
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "persons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unions" (
    "id" TEXT NOT NULL,
    "tree_id" TEXT NOT NULL,
    "partner_a_id" TEXT NOT NULL,
    "partner_b_id" TEXT,
    "kind" "UnionKind" NOT NULL DEFAULT 'unknown',
    "status" "UnionStatus" NOT NULL DEFAULT 'together',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "children" (
    "union_id" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "kind" "ChildKind" NOT NULL DEFAULT 'biological',

    CONSTRAINT "children_pkey" PRIMARY KEY ("union_id","person_id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "tree_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "place" TEXT NOT NULL,
    "map_url" TEXT,
    "rsvp_deadline" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rsvps" (
    "event_id" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "status" "RsvpStatus" NOT NULL,
    "guests" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "answered_by_user_id" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rsvps_pkey" PRIMARY KEY ("event_id","person_id")
);

-- CreateTable
CREATE TABLE "purchases" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "paypal_order_id" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'created',
    "tree_credit_granted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- CreateIndex
CREATE UNIQUE INDEX "trees_founders_union_id_key" ON "trees"("founders_union_id");

-- CreateIndex
CREATE UNIQUE INDEX "trees_invite_token_key" ON "trees"("invite_token");

-- CreateIndex
CREATE INDEX "trees_owner_user_id_idx" ON "trees"("owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tree_members_tree_id_person_id_key" ON "tree_members"("tree_id", "person_id");

-- CreateIndex
CREATE INDEX "persons_tree_id_idx" ON "persons"("tree_id");

-- CreateIndex
CREATE INDEX "unions_tree_id_idx" ON "unions"("tree_id");

-- CreateIndex
CREATE INDEX "children_person_id_idx" ON "children"("person_id");

-- CreateIndex
CREATE INDEX "events_tree_id_idx" ON "events"("tree_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_paypal_order_id_key" ON "purchases"("paypal_order_id");

-- CreateIndex
CREATE INDEX "purchases_user_id_idx" ON "purchases"("user_id");

-- AddForeignKey
ALTER TABLE "trees" ADD CONSTRAINT "trees_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trees" ADD CONSTRAINT "trees_founders_union_id_fkey" FOREIGN KEY ("founders_union_id") REFERENCES "unions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tree_members" ADD CONSTRAINT "tree_members_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tree_members" ADD CONSTRAINT "tree_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tree_members" ADD CONSTRAINT "tree_members_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "persons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "persons" ADD CONSTRAINT "persons_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unions" ADD CONSTRAINT "unions_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unions" ADD CONSTRAINT "unions_partner_a_id_fkey" FOREIGN KEY ("partner_a_id") REFERENCES "persons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unions" ADD CONSTRAINT "unions_partner_b_id_fkey" FOREIGN KEY ("partner_b_id") REFERENCES "persons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "children" ADD CONSTRAINT "children_union_id_fkey" FOREIGN KEY ("union_id") REFERENCES "unions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "children" ADD CONSTRAINT "children_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "persons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "persons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

