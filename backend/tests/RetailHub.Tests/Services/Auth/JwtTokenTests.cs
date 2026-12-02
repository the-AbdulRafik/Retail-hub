
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Moq;
using RetailHub.Api.Configurations;
using RetailHub.Api.Data;
using RetailHub.Api.DTOs.Auth;
using RetailHub.Api.Entities;
using RetailHub.Api.Services.Auth;

namespace RetailHub.Tests.Services.Auth;

public class JwtTokenTests
{
    private const string TestKey = "RetailHub_Test_Only_Signing_Key_123456789";
    private const string TestEmail = "test@example.com";

    private static JwtOptions CreateOptions() => new()
    {
        Key = TestKey,
        Issuer = "RetailHub.Test",
        Audience = "RetailHub.Test.Client",
        ExpiresInMinutes = 30
    };

    private static Mock<UserManager<ApplicationUser>> CreateUserManagerMock()
    {
        var store = new Mock<IUserStore<ApplicationUser>>();

        return new Mock<UserManager<ApplicationUser>>(
            store.Object,
            Options.Create(new IdentityOptions()),
            Mock.Of<IPasswordHasher<ApplicationUser>>(),
            Array.Empty<IUserValidator<ApplicationUser>>(),
            Array.Empty<IPasswordValidator<ApplicationUser>>(),
            Mock.Of<ILookupNormalizer>(),
            new IdentityErrorDescriber(),
            Mock.Of<IServiceProvider>(),
            Mock.Of<ILogger<UserManager<ApplicationUser>>>());
    }

    private static async Task<AuthResponse> GenerateTestTokenAsync()
    {
        var user = new ApplicationUser
        {
            Id = "user-123",
            Email = TestEmail,
            UserName = TestEmail,
            DisplayName = "Test User"
        };

        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync(user);

        userManager
            .Setup(x => x.CheckPasswordAsync(user, "Password123"))
            .ReturnsAsync(true);

        userManager
            .Setup(x => x.GetRolesAsync(user))
            .ReturnsAsync(new List<string>
            {
                IdentityRoles.Customer,
                IdentityRoles.Admin
            });

        var service = new AuthService(
            userManager.Object,
            Options.Create(CreateOptions()));

        return await service.LoginAsync(new LoginRequest
        {
            Email = TestEmail,
            Password = "Password123"
        });
    }

    private static ClaimsPrincipal ValidateToken(
        string token,
        string? signingKey = null,
        string? issuer = null,
        string? audience = null)
    {
        var options = CreateOptions();

        var parameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(signingKey ?? options.Key)),

            ValidateIssuer = true,
            ValidIssuer = issuer ?? options.Issuer,

            ValidateAudience = true,
            ValidAudience = audience ?? options.Audience,

            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };

        var handler = new JwtSecurityTokenHandler();

        return handler.ValidateToken(
            token,
            parameters,
            out _);
    }

    [Fact]
    public async Task GeneratedToken_ContainsExpectedClaims()
    {
        var response = await GenerateTestTokenAsync();

        var token = new JwtSecurityTokenHandler()
            .ReadJwtToken(response.Token);

        Assert.Equal("user-123",
            token.Claims.First(c => c.Type == JwtRegisteredClaimNames.Sub).Value);

        Assert.Equal("user-123",
            token.Claims.First(c => c.Type == ClaimTypes.NameIdentifier).Value);

        Assert.Equal(TestEmail,
            token.Claims.First(c => c.Type == JwtRegisteredClaimNames.Email).Value);

        Assert.Equal("Test User",
            token.Claims.First(c => c.Type == ClaimTypes.Name).Value);

        Assert.Contains(token.Claims,
            c => c.Type == ClaimTypes.Role && c.Value == IdentityRoles.Customer);

        Assert.Contains(token.Claims,
            c => c.Type == ClaimTypes.Role && c.Value == IdentityRoles.Admin);
    }

    [Fact]
    public async Task GeneratedToken_HasCorrectIssuerAndAudience()
    {
        var response = await GenerateTestTokenAsync();

        var token = new JwtSecurityTokenHandler()
            .ReadJwtToken(response.Token);

        Assert.Equal("RetailHub.Test", token.Issuer);
        Assert.Contains("RetailHub.Test.Client", token.Audiences);
    }

    [Fact]
    public async Task GeneratedToken_HasExpectedExpiration()
    {
        var beforeGeneration = DateTime.UtcNow;

        var response = await GenerateTestTokenAsync();

        var afterGeneration = DateTime.UtcNow;

        Assert.InRange(
            response.ExpiresAt,
            beforeGeneration.AddMinutes(29),
            afterGeneration.AddMinutes(31));
    }

    [Fact]
    public async Task GeneratedToken_WithCorrectKeyAndConfiguration_PassesValidation()
    {
        var response = await GenerateTestTokenAsync();

        var principal = ValidateToken(response.Token);

        Assert.Equal(
            "user-123",
            principal.FindFirst(ClaimTypes.NameIdentifier)?.Value);

        Assert.True(principal.IsInRole(IdentityRoles.Customer));
        Assert.True(principal.IsInRole(IdentityRoles.Admin));
    }

    [Fact]
    public async Task GeneratedToken_WithWrongSigningKey_FailsValidation()
    {
        var response = await GenerateTestTokenAsync();

        Assert.Throws<SecurityTokenInvalidSignatureException>(
            () => ValidateToken(
                response.Token,
                signingKey: "Completely_Different_Test_Key_123456789"));
    }

    [Fact]
    public async Task GeneratedToken_WithWrongIssuer_FailsValidation()
    {
        var response = await GenerateTestTokenAsync();

        Assert.Throws<SecurityTokenInvalidIssuerException>(
            () => ValidateToken(
                response.Token,
                issuer: "Wrong.Issuer"));
    }

    [Fact]
    public async Task GeneratedToken_WithWrongAudience_FailsValidation()
    {
        var response = await GenerateTestTokenAsync();

        Assert.Throws<SecurityTokenInvalidAudienceException>(
            () => ValidateToken(
                response.Token,
                audience: "Wrong.Audience"));
    }

    [Fact]
    public void ExpiredToken_FailsLifetimeValidation()
    {
        var options = CreateOptions();

        var key = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(options.Key));

        var credentials = new SigningCredentials(
            key,
            SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: options.Audience,
            claims: new[]
            {
                new Claim(ClaimTypes.NameIdentifier, "user-123")
            },
            expires: DateTime.UtcNow.AddMinutes(-5),
            signingCredentials: credentials);

        var encodedToken = new JwtSecurityTokenHandler()
            .WriteToken(token);

        Assert.Throws<SecurityTokenExpiredException>(
            () => ValidateToken(encodedToken));
    }
}