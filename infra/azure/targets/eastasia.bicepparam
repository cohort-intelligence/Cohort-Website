using '../main.bicep'

param target = 'eastasia'
param location = 'eastasia'
param appServicePlanName = empty(readEnvironmentVariable('AZURE_APP_SERVICE_PLAN_NAME', ''))
  ? 'asp-cohort-web-eastasia'
  : readEnvironmentVariable('AZURE_APP_SERVICE_PLAN_NAME', '')
param webAppName = empty(readEnvironmentVariable('AZURE_WEBAPP_NAME', ''))
  ? 'app-cohort-web-eastasia'
  : readEnvironmentVariable('AZURE_WEBAPP_NAME', '')
param stagingSlotName = 'staging'
param skuName = 'S1'
param skuTier = 'Standard'
param skuCapacity = 1
param linuxFxVersion = 'NODE|24-lts'
param appCommandLine = 'node server.mjs'
param tags = {
  environment: 'production'
  regionTarget: 'eastasia'
}
