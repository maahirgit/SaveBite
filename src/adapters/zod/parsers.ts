import { z } from 'zod';
import type { FoodCategory } from '../../domain/types';

const foodCategorySchema: z.ZodType<FoodCategory> = z.enum([
  'Pastries',
  'Meals',
  'Produce',
  'Groceries',
  'Beverages',
]);

export const publishLotInputSchema = z.object({
  vendorId: z.string().min(1),
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().min(5).max(240),
  foodCategory: foodCategorySchema,
  weightKgPerUnit: z.coerce.number().positive().max(25),
  originalPriceCents: z.coerce.number().int().positive(),
  discountedPriceCents: z.coerce.number().int().positive(),
  initialUnits: z.coerce.number().int().positive().max(500),
  pickupStartOffsetMins: z.coerce.number().int().min(0).max(600).default(0),
  pickupDurationMins: z.coerce.number().int().min(30).max(720).default(150),
  expiryBufferMins: z.coerce.number().int().min(0).max(480).default(60),
});

export const reserveLotInputSchema = z.object({
  lotId: z.string().min(1),
  customerId: z.string().min(1).default('cust_maya'),
  units: z.coerce.number().int().positive().max(20),
});

export const verifyPickupInputSchema = z.object({
  pickupCode: z.string().trim().min(4).max(24),
});

export const donateLotInputSchema = z.object({
  lotId: z.string().min(1),
  ngoName: z.string().trim().min(2).max(80).default('City Harvest Pantry'),
});

export const lotIdInputSchema = z.object({
  lotId: z.string().min(1),
});

export const reservationIdInputSchema = z.object({
  reservationId: z.string().min(1),
});
