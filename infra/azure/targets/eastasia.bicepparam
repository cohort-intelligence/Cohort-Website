using '../main.bicep'

var targetConfig = loadJsonContent('eastasia.json')

param target = targetConfig.target
param location = targetConfig.location
param appServicePlanName = empty(readEnvironmentVariable('AZURE_APP_SERVICE_PLAN_NAME', ''))
  ? 'asp-cohort-web-${targetConfig.location}'
  : readEnvironmentVariable('AZURE_APP_SERVICE_PLAN_NAME', '')
param stagingSlotName = 'staging'
param skuName = 'S1'
param skuTier = 'Standard'
param skuCapacity = 1
param linuxFxVersion = 'NODE|24-lts'
param appCommandLine = 'node server.mjs'
param tags = {
  environment: 'production'
  regionTarget: targetConfig.target
}
