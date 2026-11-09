# Amazon Bedrock

Set `AWS_REGION` (or `AWS_DEFAULT_REGION`) and provide the server with AWS credentials through the AWS SDK for JavaScript's standard Node.js credential provider chain. On AWS, prefer a narrowly scoped workload IAM role. For local development, the SDK can use temporary environment credentials, IAM Identity Center, or the standard shared AWS profile. OmniAI does not accept or persist Bedrock credentials in its provider-key table.

The adapter uses the AWS SDK v3 `ConverseStream` API. Model discovery calls `ListFoundationModels` in the configured region and filters to models reporting text input, text output, and streaming support. A successful live admin generation is still required before a model can be marked operational. Foundation model IDs from the catalogue are region-specific; inference profile IDs or ARNs can be entered manually where AWS requires them.

Grant the server identity only what the deployment needs. Discovery requires `bedrock:ListFoundationModels`. Streaming inference requires `bedrock:InvokeModelWithResponseStream` on the permitted foundation models or inference profiles. Account model access and regional availability must also be enabled in AWS. Prices are not inferred from Bedrock's model catalogue; set model rates in OmniAI when per-request cost estimates are required. Provider-reported token usage is recorded when returned by the stream.

Contract tests use fake AWS SDK clients. This environment did not have an AWS region, credentials, or Bedrock model access configured, so no live discovery or inference was performed.

References:

- [ConverseStream API](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_ConverseStream.html)
- [ListFoundationModels API](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_ListFoundationModels.html)
- [AWS SDK for JavaScript v3 credential chain](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html)
