targetScope = 'resourceGroup'

@description('Explicit Azure region for the user-assigned managed identity.')
param location string

@description('Name of the user-assigned managed identity to create.')
param identityName string

@description('Federated identity credential name (unique within the managed identity).')
param federatedCredentialName string = 'github-actions-oidc'

@description('Exact GitHub Actions OIDC sub claim to trust (for example, repo:<owner>@<owner-id>/<repo>@<repo-id>:environment:cohort-website-release-environment).')
@minLength(1)
param githubOidcSubject string

@description('Permission scope to grant: infraResourceGroup grants Web Plan Contributor + Website Contributor on the resource group; releaseWebApp grants Website Contributor on the target web app and its slots only.')
@allowed([
  'infraResourceGroup'
  'releaseWebApp'
])
param roleAssignmentMode string

@description('Existing Azure Web App name. Required when roleAssignmentMode is releaseWebApp.')
param webAppName string = ''

@description('Optional resource tags.')
param tags object = {}

var webPlanContributorRoleId = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  '2cc479cb-7b4d-49a8-b449-8c00fd0f0a4b'
)
var websiteContributorRoleId = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  'de139f84-1756-47ae-9be6-808fbbe84772'
)

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: identityName
  location: location
  tags: union(
    {
      application: 'cohort-website'
      managedBy: 'bicep-bootstrap'
      purpose: roleAssignmentMode
    },
    tags
  )
}

resource githubFic 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: identity
  name: federatedCredentialName
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: githubOidcSubject
    audiences: [
      'api://AzureADTokenExchange'
    ]
  }
}

resource rgWebPlanRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (roleAssignmentMode == 'infraResourceGroup') {
  name: guid(resourceGroup().id, identity.id, webPlanContributorRoleId)
  scope: resourceGroup()
  properties: {
    roleDefinitionId: webPlanContributorRoleId
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource rgWebsiteRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (roleAssignmentMode == 'infraResourceGroup') {
  name: guid(resourceGroup().id, identity.id, websiteContributorRoleId)
  scope: resourceGroup()
  properties: {
    roleDefinitionId: websiteContributorRoleId
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource targetWebApp 'Microsoft.Web/sites@2024-11-01' existing = {
  name: roleAssignmentMode == 'releaseWebApp' ? webAppName : 'unused-when-rg-scoped'
}

resource siteWebsiteRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (roleAssignmentMode == 'releaseWebApp') {
  name: guid(resourceGroup().id, webAppName, identity.id, websiteContributorRoleId)
  scope: targetWebApp
  properties: {
    roleDefinitionId: websiteContributorRoleId
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output identityResourceId string = identity.id
output clientId string = identity.properties.clientId
output principalId string = identity.properties.principalId
output tenantId string = subscription().tenantId
output trustedOidcSubject string = githubOidcSubject
