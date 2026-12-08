// Vitest 5 JSON counts each file task plus its describe tasks as suites.
export const suite = name => `/workspace/apps/registry-api/test/offline/${name}.test.ts`;
export function report(names = ["fictional-evidence"]) {
  return {
    startTime: 1000, success: true,
    numTotalTestSuites: names.length * 2, numPassedTestSuites: names.length * 2,
    numFailedTestSuites: 0, numPendingTestSuites: 0,
    numTotalTests: names.length, numPassedTests: names.length,
    numFailedTests: 0, numPendingTests: 0, numTodoTests: 0,
    testResults: names.map(name => ({
      name: suite(name), status: "passed", startTime: 1000, endTime: 1001, message: "",
      assertionResults: [{ title: "reopens fictional evidence", ancestorTitles: ["citations"],
        fullName: "citations reopens fictional evidence", status: "passed", failureMessages: [] }],
    })),
  };
}
