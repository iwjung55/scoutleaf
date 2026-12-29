# Scoutleaf walkthrough

All words below come from the rendered app, including its own simulated greenhouse records. A hypothetical input of 30 plants is from the README walkthrough. The recording contains no external pages or invented metrics.

## Opening and scroll story

src/index.html 13-24, src/brand.html 1, src/home.js 1-44 and 86-106

```text
Skip to content
Scoutleaf
Field guide
Journal
yellow sticky trap
House 3 / B4
16 Sep
19 suggested marks
7 days
Previous week
38 whiteflies
On the leaves
Fewer
Fewer on both checks
Was the spray
worth it?

Photograph a yellow sticky trap. Compare whitefly counts before and after a spray, then see what it would take to break even.

Add trap photo
Try the demo
Enter a count
See how it works
from the greenhouse
Check the circles.

Scoutleaf marks likely whiteflies. Tap a missed insect or remove a stray circle. You decide which ones count.

Try this photo
in your journal
Read the two cards together.

We compare catches per day at the same spot, then look for a matching change on the plants. A lower count alone can’t prove the spray worked.

See a sample review
Back to top
Photos stay on this device
```

## Review circles

src/lens.js 215-705, src/common.js 47-68, model/detect.js 1-95, assets/card.jpg

```text
Skip to content
Scoutleaf
Field guide
Demo journal
Demo greenhouse / Practice records only
Exit demo
Back
Crop to card
Change photo
Undo
Hide
1×
Check the count
19
whiteflies

The scan can miss whiteflies on dense cards.

Check uncircled spots too. Tap a circle to remove it or a missed whitefly to mark it.

Confirm count
Review in sections
Enter count by hand
Move with arrow keys. Press Enter to add or remove a circle. Use the bracket keys to visit circles.
```

## Card comparison

src/report.js 9-158, src/common.js 83-91, src/evidence.js 90-147

```text
Skip to content
Scoutleaf
Field guide
Demo journal
Demo greenhouse / Practice records only
Exit demo
Demo journal
Edit entry
Save review

House 3 / B4
16 Sept 2026

Both checks improved
50% fewer per day
House 3 / B4

Catches per day fell and you saw fewer whiteflies on leaves. This can’t prove the spray caused the drop.

Earlier card
31 Aug – 7 Sept 2026
5.43 / day

38 adults over 7 days

This card
9 Sept – 16 Sept 2026
2.71 / day

19 adults over 7 days

On the leaves
Fewer than last time

Update
Whitefly spray
8 Sept 2026
C$84
Was it worth C$84?

At C$4 per plant, the spray would need to protect 21 saleable plants to cover its cost. The count can’t tell us how many it saved.

Break-even estimate
Margin per saleable plant in C$

Sale price minus variable costs, excluding this spray.

What if the spray protected this many plants?

Fictional example. Estimates clear when you leave this review.

Next check

Check the next card and the same plants to see if the drop lasts.

Same bench as the first card.

Photo count checked

Practice review with fictional history, plant checks and cost.

Download marked photo
Try a real card
See demo journal
```

## Hypothetical 30 plants

src/report.js 26-81, README.md 12, video/render.cjs scenario input

```text
Skip to content
Scoutleaf
Field guide
Demo journal
Demo greenhouse / Practice records only
Exit demo
Demo journal
Edit entry
Save review

House 3 / B4
16 Sept 2026

Both checks improved
50% fewer per day
House 3 / B4

Catches per day fell and you saw fewer whiteflies on leaves. This can’t prove the spray caused the drop.

Earlier card
31 Aug – 7 Sept 2026
5.43 / day

38 adults over 7 days

This card
9 Sept – 16 Sept 2026
2.71 / day

19 adults over 7 days

On the leaves
Fewer than last time

Update
Whitefly spray
8 Sept 2026
C$84
Was it worth C$84?

At C$4 per plant, the spray would need to protect 21 saleable plants to cover its cost. The count can’t tell us how many it saved.

Break-even estimate
Margin per saleable plant in C$

Sale price minus variable costs, excluding this spray.

What if the spray protected this many plants?

Fictional example. Estimates clear when you leave this review.

Protecting 30 plants would leave you C$36 above break-even.

Next check

Check the next card and the same plants to see if the drop lasts.

Same bench as the first card.

Photo count checked

Practice review with fictional history, plant checks and cost.

Download marked photo
Try a real card
See demo journal
```

## Demo journal

src/journal.js 42-112, src/evidence.js 39-148, src/common.js 83-88

```text
Skip to content
Scoutleaf
Field guide
Demo journal
Demo greenhouse / Practice records only
Exit demo
Leave demo
Export CSV
Demo journal

Practice entries are separate from your saved cards.

Restart demo
All cards (2)
Station review
House 3 / B4
16 Sept 2026
19 whiteflies
2.71 per day
Both checks improved
Sprayed 8 Sept 2026
House 3 / B4
7 Sept 2026
38 whiteflies
5.43 per day
First card at this station
No spray logged
1 location
Check for missing cards
```
