const JIRA_CLOUD_ID = process.env.JIRA_CLOUD_ID;
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;
const JIRA_EMAIL = process.env.JIRA_EMAIL;

const url = `https://api.atlassian.com/ex/jira/${JIRA_CLOUD_ID}/rest/api/3/search/jql`;
const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString("base64");

const nrZlecenia = "customfield_10044";
const kwota = "customfield_10046";
const przychod = "customfield_10045";

const project = "AD"
const since = null;
const until = null;



async function getJiraIssues(since, until) {
    const response = await fetch(url, {
    method: "POST",
    headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
        "Content-Type": "application/json",
    },
    body: JSON.stringify({
        jql: `project = ${project}
              ORDER BY key ASC
              ${!since || !until ? "" : 
                `
                AND created >= "${since}"
                AND created < "${until}"
                `
              }
             `,
        fields: ["summary", "issuetype", "parent", "labels", "created", nrZlecenia, kwota, przychod],
        maxResults: 50,
    }),
    });
    const data = await response.json();
    return data;
};

await getJiraIssues(since, until).then((data) => {
    console.table(data.issues.map(({ key, fields }) => ({
        klucz: key,
        nazwa: fields.summary,
        typ: fields.issuetype?.name,
        nadrzedne: fields.parent?.key ?? null,
        // etykiety: fields.labels?.join(", "),
        nrZlecenia: fields[nrZlecenia],
        kwota: fields[kwota],
        przychod: fields[przychod],
        data: fields.created.split("T")[0],
    })));
});