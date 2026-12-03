import Decimal from "decimal.js";

const { JIRA_CLOUD_ID, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;

if (!JIRA_CLOUD_ID || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  throw new Error("Jira authentication variables are not set.");
}

const baseURL =`https://api.atlassian.com/ex/jira/${encodeURIComponent(JIRA_CLOUD_ID)}/rest/api/3/search/jql`;

const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString("base64");

const requestedFields = {
  orderId: "customfield_10044",
  audioTime: "customfield_10080",
  animationTime: "customfield_10081",
  customerServiceTime: "customfield_10082",
  purchasesCost: "customfield_10046",
  electricityCost: "customfield_10083",
  revenue: "customfield_10045",
  issueType: "issuetype",
  parent: "parent"
};

export async function getIssues({project, since, until}, { signal } = {}) {

    signal?.throwIfAborted();

    const allIssues = [];
    let nextPageToken;

    if (since && until && since >= until) {
      throw new Error("Starting date must be earlier than ending date.");
    }

    const filters = [`project = "${project}"`, `statusCategory = "Done"`];  

    if (since) filters.push(`created >= "${since}"`);
    if (until) filters.push(`created < "${until}"`);

    const jql = `${filters.join(" AND ")} ORDER BY key ASC`;
    // const jql = 'key = "AD-2093"'

    do {

      signal?.throwIfAborted();

      const body = {
          jql,
          fields: Object.values(requestedFields),
          maxResults: 100,
          ...(nextPageToken ? { nextPageToken } : {}),
      }

      const response = await fetch(`${baseURL}`, {
          method: "POST",
          headers: {
          Authorization: `Basic ${auth}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: signal
            ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
            : AbortSignal.timeout(30000),
      });

      if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          const details =
          error.errorMessages?.join(" ") || response.statusText;

          throw new Error(`Jira HTTP ${response.status}: ${details}`);
      }

      const page = await response.json();
      allIssues.push(...page.issues);

      if (page.isLast) break;

      if (!page.nextPageToken || page.nextPageToken === nextPageToken) {
        throw new Error("Jira did not return a valid next page token.");
      }

      nextPageToken = page.nextPageToken;

  } while (true)

  const data = { issues: allIssues };

  // return data
  const issues = data.issues.map(({ key, fields }) => ({
    key,
    orderId: fields[requestedFields.orderId],
    issueType: fields[requestedFields.issueType].name,
    parentKey: fields[requestedFields.parent]?.key ?? null,
    audioTime: fields[requestedFields.audioTime] ?? null,
    animationTime: fields[requestedFields.animationTime] ?? null,
    customerServiceTime: fields[requestedFields.customerServiceTime] ?? null,
    purchasesCost: fields[requestedFields.purchasesCost] ?? null,
    electricityCost: fields[requestedFields.electricityCost] ?? null,
    revenue: fields[requestedFields.revenue] ?? null,
  }));

  const epics = issues.filter(
    issue => issue.issueType === "Epic").map(issue => ({
    key: issue.key,
    orderId: issue.orderId,
    revenue: issue.revenue,
    audioTime: 0,
    animationTime: 0,
    customerServiceTime: 0,
    purchasesCost: 0,
    electricityCost: 0,
  }));

  for (const epic of epics) {
    const matchingIssues = issues.filter(issue => issue.parentKey === epic.key && issue.issueType === "Task")

    epic.audioTime = matchingIssues.reduce((sum, matchingIssue) => sum + (matchingIssue.audioTime ?? 0), 0)
    epic.animationTime = matchingIssues.reduce((sum, matchingIssue) => sum + (matchingIssue.animationTime ?? 0), 0)
    epic.customerServiceTime = matchingIssues.reduce((sum, matchingIssue) => sum + (matchingIssue.customerServiceTime ?? 0), 0)
    epic.purchasesCost = matchingIssues.reduce((sum, matchingIssue) => sum + (matchingIssue.purchasesCost ?? 0), 0)
    epic.electricityCost = matchingIssues.reduce((sum, matchingIssue) => sum + (matchingIssue.electricityCost ?? 0), 0)
  }

  // Simplification for test purposes. Only projects having non zero values for either fields will be returned.
  const eligibleEpics = epics.filter(epic =>
    epic.animationTime > 0 && 
    epic.audioTime > 0 && 
    epic.customerServiceTime > 0 && 
    epic.purchasesCost > 0 && 
    epic.electricityCost > 0 && 
    epic.revenue > 0
  );

  return {
    project: project,
    since: since ?? null,
    until: until ?? null,
    projects: eligibleEpics,
    projectCount: eligibleEpics.length,
    isLast: data.isLast,
  };
}

  // {
  //     "expand": "renderedFields,names,schema,operations,editmeta,changelog,versionedRepresentations",
  //     "id": "10014",
  //     "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/issue/10014",
  //     "key": "AD-24",
  //     "fields": {
  //       "issuetype": {
  //         "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/issuetype/10000",
  //         "id": "10000",
  //         "description": "A big user story that needs to be broken down. Created by Jira Software - do not edit or delete.",
  //         "iconUrl": "https://kimbierowicz.atlassian.net/images/icons/issuetypes/epic.svg",
  //         "name": "Epic",
  //         "subtask": false,
  //         "hierarchyLevel": 1
  //       },
  //       "customfield_10080": null,
  //       "customfield_10081": null,
  //       "customfield_10082": null,
  //       "customfield_10044": "ZL-004",
  //       "customfield_10045": 47200,
  //       "customfield_10046": null
  //     }
  //   },
  //   {
  //     "expand": "renderedFields,names,schema,operations,editmeta,changelog,versionedRepresentations",
  //     "id": "10053",
  //     "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/issue/10053",
  //     "key": "AD-25",
  //     "fields": {
  //       "issuetype": {
  //         "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/issuetype/10006",
  //         "id": "10006",
  //         "description": "A small, distinct piece of work.",
  //         "iconUrl": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/2/universal_avatar/view/type/issuetype/avatar/10318?size=medium",
  //         "name": "Task",
  //         "subtask": false,
  //         "avatarId": 10318,
  //         "hierarchyLevel": 0
  //       },
  //       "parent": {
  //         "id": "10014",
  //         "key": "AD-24",
  //         "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/issue/10014",
  //         "fields": {
  //           "summary": "Brand Awareness Campaign - Cedar Bank",
  //           "status": {
  //             "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/status/10004",
  //             "description": "",
  //             "iconUrl": "https://kimbierowicz.atlassian.net/images/icons/statuses/generic.png",
  //             "name": "Selected for Development",
  //             "id": "10004",
  //             "statusCategory": {
  //               "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/statuscategory/2",
  //               "id": 2,
  //               "key": "new",
  //               "colorName": "blue-gray",
  //               "name": "To Do"
  //             }
  //           },
  //           "issuetype": {
  //             "self": "https://api.atlassian.com/ex/jira/d92f8cfa-14c4-43b4-ac45-c4b37c87eafb/rest/api/3/issuetype/10000",
  //             "id": "10000",
  //             "description": "A big user story that needs to be broken down. Created by Jira Software - do not edit or delete.",
  //             "iconUrl": "https://kimbierowicz.atlassian.net/images/icons/issuetypes/epic.svg",
  //             "name": "Epic",
  //             "subtask": false,
  //             "hierarchyLevel": 1
  //           }
  //         }
  //       },
  //       "customfield_10080": null,
  //       "customfield_10081": null,
  //       "customfield_10082": null,
  //       "customfield_10044": "ZL-004",
  //       "customfield_10045": null,
  //       "customfield_10046": 1050
  //     }
  //   }
