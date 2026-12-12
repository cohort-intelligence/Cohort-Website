targetScope = 'resourceGroup'

@description('Explicit Azure region validated by the workflows. Never derived from the resource group location.')
param location string

@description('Name of the pre-production staging slot.')
param stagingSlotName string = 'staging'

@description('Additional resource tags.')
param tags object = {}

var commonTags = union(
  {
    application: 'cohort-website'
    environment: 'production'
    managedBy: 'bicep'
    target: location
  },
  tags
)

module plan 'modules/app-service-plan.bicep' = {
  name: 'asp-cohort-web-${location}'
  params: {
    location: location
    name: 'asp-cohort-web-${location}'
    tags: commonTags
  }
}

module site 'modules/web-app.bicep' = {
  name: 'cohort-website-${location}'
  params: {
    location: location
    appServicePlanId: plan.outputs.id
    webAppName: 'cohort-website-${location}'
    stagingSlotName: stagingSlotName
    tags: commonTags
  }
}

output productionDefaultHostName string = site.outputs.productionDefaultHostName
output stagingDefaultHostName string = site.outputs.stagingDefaultHostName
