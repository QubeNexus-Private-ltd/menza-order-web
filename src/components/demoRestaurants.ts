export type DietaryCategory = 'veg' | 'mixed' | 'nonveg';
export interface DemoRestaurant {
  id: string;
  name: string;
  cuisine: string;
  category: DietaryCategory;
  rating: number;
  reviews: number;
  colour: string;
}

// Illustrative content only. Replace with a public discovery API before presenting real listings.
export const demoRestaurants: DemoRestaurant[] = [
  { id: '1', name: 'The Green Table', cuisine: 'Indian · Vegetarian', category: 'veg', rating: 4.8, reviews: 245, colour: 'sage' },
  { id: '2', name: 'Saffron Kitchen', cuisine: 'North Indian · Tandoor', category: 'mixed', rating: 4.7, reviews: 186, colour: 'saffron' },
  { id: '3', name: 'The Spice House', cuisine: 'Grill · Indian', category: 'nonveg', rating: 4.6, reviews: 132, colour: 'clay' },
  { id: '4', name: 'Curry Leaf', cuisine: 'South Indian · Vegetarian', category: 'veg', rating: 4.5, reviews: 98, colour: 'olive' },
  { id: '5', name: 'Copper & Spice', cuisine: 'Indian · Contemporary', category: 'mixed', rating: 4.4, reviews: 172, colour: 'terracotta' },
  { id: '6', name: 'Charcoal House', cuisine: 'Grill · Tandoor', category: 'nonveg', rating: 4.3, reviews: 86, colour: 'clay' },
  { id: '7', name: 'Garden Plate', cuisine: 'Vegetarian · Indian', category: 'veg', rating: 4.2, reviews: 64, colour: 'sage' },
  { id: '8', name: 'The Dining Room', cuisine: 'Indian · Multi-cuisine', category: 'mixed', rating: 4.1, reviews: 113, colour: 'saffron' },
];
