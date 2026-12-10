# Landing page discovery integration

The public landing page currently has no public restaurant discovery or campaign feed. `getMyRestaurants` calls an authenticated staff endpoint and must not be used as a customer directory. The existing public store profile and catalog calls require a known restaurant identifier. The page keeps QR ordering available and displays explicitly labelled sample listings; it does not request location or claim that the samples represent live restaurants, offers or distances.

To complete restaurant discovery, the backend needs an agreed public, customer-safe listing contract with a stable restaurant identifier and an existing supported menu/QR entry identifier, name, image URL, address and availability. It also needs documented dietary classification (pure vegetarian, mixed, pure non-vegetarian), actual aggregate rating and review count, and coordinates or an explicitly defined server-calculated distance and location search behavior. Unknown values must be distinguishable from zero and from a classification. A separate public campaign feed needs approved creative, accessible text, validity dates and safe destinations. Confirm pagination, error semantics, image policy and whether location is required before integration.

Once those contracts exist, fetch the directory once, derive nearby and rated lists and dietary sections from that shared response, and route restaurant selection through the existing validated menu flow. Nearby should show five initially and reveal three more per click; omit empty dietary categories. Do not infer classification from names, images, or individual menu items. No endpoint or response shape has been assumed in this change.

## Demo preview

The landing page currently displays explicitly labelled illustrative restaurants, ratings, review counts and dietary categories from `src/components/demoRestaurants.ts`. They have no menu links and do not use location; the nearby section is an illustration, not a proximity result. The carousel contains generic Menza messages, not real offers. Replace the demo data and remove the preview notice only after a public backend contract is available and integrated. The QR scanner continues to use the existing ordering flow.

