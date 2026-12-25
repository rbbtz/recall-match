# Recall Match

**A recall notice names lots. A hospital shelf holds boxes. This finds the boxes that match and says plainly when it cannot tell.**

**[Open the live demo](https://rbbtz.github.io/recall-match/)**

![Boxes on steel shelves, six with rust pull tags and three with coral check tags](docs/screenshot.png)

The hospital and its stock are invented. The recalls, product numbers and recalled lots are real FDA records.

---

## The problem

A recall works only if someone finds the product. The notice arrives as a letter or an email, and the lots sit inside a long paragraph of text. Stock is spread across supply rooms, operating rooms and consignment closets.

A 2026 lawsuit claims a patient received a recalled implant [about seven months after the recall](https://medcitynews.com/2026/03/when-recalls-fail-the-gap-between-notification-and-action/). The article is by the founder of a company that sells recall software, and the claim has not been proven. The gap it describes is the one this tool works on.

## Who it is for

**Primary user:** a supply chain or recall coordinator at a hospital.

**Job to be done:** when a recall is announced, tell me which boxes on which shelves to pull and which ones a person has to look at.

## What it does

| Feature | Why it is there |
|---|---|
| Reads the barcode on the box | A device barcode holds the product number, lot and expiration date |
| Reads lots out of recall text | FDA publishes them as free text, including ranges and "all lots" |
| Gives four answers, not two | "Check by hand" is safer than a wrong "clear" |
| Shows the matching words from the recall | Nobody should pull stock because a program said so |
| Makes a pull list by location | That is the sheet someone walks the floor with |
| Asks FDA about older recalls | The page holds recalls reported since January 2026 |

## The rule that matters most

**It never calls a recalled product clear unless it has read the lots.** If a lot is missing, the wording is vague or the text was too long to keep whole, the answer is "check."

My first version read only the first place a recall named a product. Some recalls name it several times with different lots each time, so it could have cleared a recalled box. It now reads every mention.

## How I checked it

I took 1,226 real pairs of product and recalled lot from the FDA records. All 1,226 were caught. When I altered the lot numbers, none were marked to pull.

Those pairs come from the same records the rules were written against. It shows the rules read this text well, not how they would do in a stockroom.

## Why it looks this way

The page is a stockroom. Every product is a box on the shelf where it sits, and a tag hangs from the ones that need action. The person using it is about to walk to those shelves. The typeface is B612, which Airbus commissioned for cockpit screens.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## Limits

- FDA says its data may be incomplete and should not be the only basis for decisions about care. This is not medical or regulatory advice.
- It matches product numbers. A recall that names only a model or a description will not be found.
- 288 of the 2,952 recalls were cut because their lot lists are very long. Those always say "check."
- It covers medical devices, not drugs.

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** hours from a recall to the last affected box leaving the shelf
- **Leading signal:** share of recall lines settled without a phone call
- **Guardrail:** recalled boxes marked clear, with a target of zero

## Data

[openFDA device enforcement reports](https://open.fda.gov/apis/device/enforcement/), updated December 23, 2026. It holds the 2,952 ongoing recalls reported since January 1, 2026. [`scripts/get_recalls.py`](scripts/get_recalls.py) rebuilds it.

## Run it

Download the folder and open `index.html`. There is nothing to install. Run the tests with Node 20 or later:

```
npm test
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. This is an independent project and is not connected to the FDA or any manufacturer.

MIT License.
