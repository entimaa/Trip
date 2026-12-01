# Tour visibility and capacity fix

## Fixed
- Public tours now include legacy active records that did not yet contain `status`, `isPublished`, or tour approval fields.
- Explicitly cancelled, archived, hidden, or rejected tours remain hidden.
- Newly created tours always receive `status: active`, `isPublished: true`, `approvalStatus: approved`, and a capacity.
- Guides can publish or hide a tour without deleting it.
- Tour edit supports capacity, visibility, and a replacement image.
- Booking checks that the tour and guide are currently available.
- More than one traveler may book the same date until capacity is reached.
- Sold-out and remaining-seat errors are returned clearly.

## Important
Restart the backend after replacing the project. Existing legacy tours do not need manual database editing because the public route handles their missing fields.
