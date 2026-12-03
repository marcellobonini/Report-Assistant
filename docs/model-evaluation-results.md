# Model Evaluation Results
### Models were evaluated based on three criteria:
- correctly interpreting time constraints e.g. first week of 2026 would be 01-01-2026 - 08-01-2026, 
- correctly choosing and using tools (getIssues, excelWriteWorksheet),
- presenting correct data compliant with test-results based on dataset.

Models can earn up to 9 points, one point for:
- correctly interpreting each time constrain, one point for each 1 week, 1 month, 1 quarter, 1/2 year and 1 year,
- reporting on data,
- creating an excel report,
- presenting correct data matching test results based on dataset (one point for response, one for excel).

Prompts used for evaluation:
>create an excel report on AD project for the (first week of 2026 / first quarter of 2026 / ...)
>report on AD project for the (first week of 2026 / first month of 2026 / ...)

## Qwen3.5-4b Q4
#### Passed criteria: 9/9

Model correctly passed three prepared test criteria with all of test data (91 projects). Even that model's response reported timeframe of till 31.12.2026 it correctly selected timeframe for tools which resulted in correct data reporting.

## Qwen3-1.7b Q4
#### Passed criteria: 2/8

Model correctly understood when to create an excel report and when to just output information for the user.

#### Downsides
- Model's maximum context window of 40960 tokens isn't sufficient to fit whole test data (91 projects during span of a year)
- After creating excel report, model didn't return a message to the user, instead went into loop and created second report
- Model returned wrong data as it didn't understand intruction about time boundaries adn requested data until 30.06.2026 instead of 01.07.2026. Until date is exclusive as stated in tool parameters description:
```javascript
since: z.iso.date().nullish().describe("Inclusive date YYYY-MM-DD. Omit for all history."),
until: z.iso.date().nullish().describe("Exclusive date YYYY-MM-DD. Omit for no upper bound."),
```

## Qwen3.5-2b Q8
#### Passed criteria 1.5/8

Model managed to provide user with requested data and successfully created a report. Although data accuracy in excel report was off by less than 1 PLN, 0.5 point was given to the model.

## Nanbeige4-3B-Thinking-2511 65536 token context window
#### Passed criteria 1/8

Model failed every test besides getting data out of jira but reported data was wrong and model's maximum context window did not fit whole dataset.

# Conclusions
The only model that successfully passed all tests is Qwen3.5-4b with 4 bit quantization. Rest of tested models failed in correctly selecting time frame which also reslted in wrong reported data.