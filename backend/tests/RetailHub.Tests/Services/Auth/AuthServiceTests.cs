
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Moq;
using RetailHub.Api.Common;
using RetailHub.Api.Configurations;
using RetailHub.Api.Data;
using RetailHub.Api.DTOs.Auth;
using RetailHub.Api.Entities;
using RetailHub.Api.Services.Auth;

namespace RetailHub.Tests.Services.Auth;

public class AuthServiceTests
{
    private const string TestEmail = "test@example.com";
    private const string TestPassword = "Password123";
    private const string TestKey = "RetailHub_Test_Only_Signing_Key_123456789";

    private static JwtOptions CreateJwtOptions() => new()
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

    private static AuthService CreateAuthService(
        Mock<UserManager<ApplicationUser>> userManagerMock)
    {
        return new AuthService(
            userManagerMock.Object,
            Options.Create(CreateJwtOptions()));
    }

    // ---------------- REGISTER TESTS ----------------

    [Fact]
    public async Task RegisterAsync_WhenEmailAlreadyExists_ThrowsConflictException()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync(new ApplicationUser { Email = TestEmail });

        var service = CreateAuthService(userManager);

        var request = new RegisterRequest
        {
            DisplayName = "Test User",
            Email = TestEmail,
            Password = TestPassword
        };

        await Assert.ThrowsAsync<ConflictException>(
            () => service.RegisterAsync(request));

        userManager.Verify(
            x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                It.IsAny<string>()),
            Times.Never);
    }

    [Fact]
    public async Task RegisterAsync_WithNewUser_CreatesUserAndAssignsCustomerRole()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync((ApplicationUser?)null);

        userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                TestPassword))
            .ReturnsAsync(IdentityResult.Success);

        userManager
            .Setup(x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                IdentityRoles.Customer))
            .ReturnsAsync(IdentityResult.Success);

        userManager
            .Setup(x => x.GetRolesAsync(It.IsAny<ApplicationUser>()))
            .ReturnsAsync(new List<string> { IdentityRoles.Customer });

        var service = CreateAuthService(userManager);

        var request = new RegisterRequest
        {
            DisplayName = "Test User",
            Email = TestEmail,
            Password = TestPassword
        };

        var response = await service.RegisterAsync(request);

        Assert.NotNull(response);
        Assert.False(string.IsNullOrWhiteSpace(response.Token));
        Assert.Equal(TestEmail, response.User.Email);
        Assert.Equal("Test User", response.User.DisplayName);
        Assert.Contains(IdentityRoles.Customer, response.User.Roles);

        userManager.Verify(
            x => x.CreateAsync(
                It.Is<ApplicationUser>(u =>
                    u.Email == TestEmail &&
                    u.UserName == TestEmail &&
                    u.DisplayName == "Test User" &&
                    u.EmailConfirmed),
                TestPassword),
            Times.Once);

        userManager.Verify(
            x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                IdentityRoles.Customer),
            Times.Once);
    }

    [Fact]
    public async Task RegisterAsync_WhenEmailHasWhitespace_TrimsEmail()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync((ApplicationUser?)null);

        userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                TestPassword))
            .ReturnsAsync(IdentityResult.Success);

        userManager
            .Setup(x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                IdentityRoles.Customer))
            .ReturnsAsync(IdentityResult.Success);

        userManager
            .Setup(x => x.GetRolesAsync(It.IsAny<ApplicationUser>()))
            .ReturnsAsync(new List<string> { IdentityRoles.Customer });

        var service = CreateAuthService(userManager);

        var request = new RegisterRequest
        {
            DisplayName = " Test User ",
            Email = "  test@example.com  ",
            Password = TestPassword
        };

        var response = await service.RegisterAsync(request);

        Assert.Equal(TestEmail, response.User.Email);
        Assert.Equal("Test User", response.User.DisplayName);

        userManager.Verify(
            x => x.FindByEmailAsync(TestEmail),
            Times.Once);
    }

    [Fact]
    public async Task RegisterAsync_WhenUserCreationFails_ThrowsBadRequestException()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync((ApplicationUser?)null);

        userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                TestPassword))
            .ReturnsAsync(IdentityResult.Failed(
                new IdentityError { Description = "Password is invalid." }));

        var service = CreateAuthService(userManager);

        var request = new RegisterRequest
        {
            DisplayName = "Test User",
            Email = TestEmail,
            Password = TestPassword
        };

        var exception = await Assert.ThrowsAsync<BadRequestException>(
            () => service.RegisterAsync(request));

        Assert.Contains("Password is invalid.", exception.Message);

        userManager.Verify(
            x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                It.IsAny<string>()),
            Times.Never);
    }

    [Fact]
    public async Task RegisterAsync_WhenRoleAssignmentFails_ThrowsInvalidOperationException()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync((ApplicationUser?)null);

        userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                TestPassword))
            .ReturnsAsync(IdentityResult.Success);

        userManager
            .Setup(x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                IdentityRoles.Customer))
            .ReturnsAsync(IdentityResult.Failed(
                new IdentityError { Description = "Role assignment failed." }));

        var service = CreateAuthService(userManager);

        var request = new RegisterRequest
        {
            DisplayName = "Test User",
            Email = TestEmail,
            Password = TestPassword
        };

        var exception = await Assert.ThrowsAsync<InvalidOperationException>(
            () => service.RegisterAsync(request));

        Assert.Contains("Role assignment failed.", exception.Message);

        userManager.Verify(
            x => x.GetRolesAsync(It.IsAny<ApplicationUser>()),
            Times.Never);
    }

    // ---------------- LOGIN TESTS ----------------

    [Fact]
    public async Task LoginAsync_WithValidCredentials_ReturnsAuthResponse()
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
            .Setup(x => x.CheckPasswordAsync(user, TestPassword))
            .ReturnsAsync(true);

        userManager
            .Setup(x => x.GetRolesAsync(user))
            .ReturnsAsync(new List<string> { IdentityRoles.Customer });

        var service = CreateAuthService(userManager);

        var response = await service.LoginAsync(new LoginRequest
        {
            Email = TestEmail,
            Password = TestPassword
        });

        Assert.NotNull(response);
        Assert.False(string.IsNullOrWhiteSpace(response.Token));
        Assert.Equal("user-123", response.User.Id);
        Assert.Equal(TestEmail, response.User.Email);
        Assert.Contains(IdentityRoles.Customer, response.User.Roles);

        Assert.True(response.ExpiresAt > DateTime.UtcNow);
    }

    [Fact]
    public async Task LoginAsync_WhenEmailDoesNotExist_ThrowsUnauthorizedException()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync((ApplicationUser?)null);

        var service = CreateAuthService(userManager);

        var request = new LoginRequest
        {
            Email = TestEmail,
            Password = TestPassword
        };

        await Assert.ThrowsAsync<UnauthorizedAppException>(
            () => service.LoginAsync(request));

        userManager.Verify(
            x => x.CheckPasswordAsync(
                It.IsAny<ApplicationUser>(),
                It.IsAny<string>()),
            Times.Never);
    }

    [Fact]
    public async Task LoginAsync_WhenPasswordIsIncorrect_ThrowsUnauthorizedException()
    {
        var user = new ApplicationUser
        {
            Id = "user-123",
            Email = TestEmail
        };

        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync(user);

        userManager
            .Setup(x => x.CheckPasswordAsync(user, "WrongPassword123"))
            .ReturnsAsync(false);

        var service = CreateAuthService(userManager);

        var request = new LoginRequest
        {
            Email = TestEmail,
            Password = "WrongPassword123"
        };

        await Assert.ThrowsAsync<UnauthorizedAppException>(
            () => service.LoginAsync(request));

        userManager.Verify(
            x => x.GetRolesAsync(It.IsAny<ApplicationUser>()),
            Times.Never);
    }

    [Fact]
    public async Task LoginAsync_WhenEmailHasWhitespace_TrimsEmail()
    {
        var user = new ApplicationUser
        {
            Id = "user-123",
            Email = TestEmail
        };

        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByEmailAsync(TestEmail))
            .ReturnsAsync(user);

        userManager
            .Setup(x => x.CheckPasswordAsync(user, TestPassword))
            .ReturnsAsync(true);

        userManager
            .Setup(x => x.GetRolesAsync(user))
            .ReturnsAsync(new List<string> { IdentityRoles.Customer });

        var service = CreateAuthService(userManager);

        var response = await service.LoginAsync(new LoginRequest
        {
            Email = "  test@example.com  ",
            Password = TestPassword
        });

        Assert.Equal(TestEmail, response.User.Email);

        userManager.Verify(
            x => x.FindByEmailAsync(TestEmail),
            Times.Once);
    }

    // ---------------- CURRENT USER TESTS ----------------

    [Fact]
    public async Task GetCurrentUserAsync_WhenUserExists_ReturnsUserDetails()
    {
        var user = new ApplicationUser
        {
            Id = "user-123",
            Email = TestEmail,
            DisplayName = "Test User"
        };

        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByIdAsync("user-123"))
            .ReturnsAsync(user);

        userManager
            .Setup(x => x.GetRolesAsync(user))
            .ReturnsAsync(new List<string>
            {
                IdentityRoles.Customer
            });

        var service = CreateAuthService(userManager);

        var response = await service.GetCurrentUserAsync("user-123");

        Assert.Equal("user-123", response.Id);
        Assert.Equal(TestEmail, response.Email);
        Assert.Equal("Test User", response.DisplayName);
        Assert.Contains(IdentityRoles.Customer, response.Roles);
    }

    [Fact]
    public async Task GetCurrentUserAsync_WhenUserDoesNotExist_ThrowsNotFoundException()
    {
        var userManager = CreateUserManagerMock();

        userManager
            .Setup(x => x.FindByIdAsync("missing-user"))
            .ReturnsAsync((ApplicationUser?)null);

        var service = CreateAuthService(userManager);

        await Assert.ThrowsAsync<NotFoundException>(
            () => service.GetCurrentUserAsync("missing-user"));

        userManager.Verify(
            x => x.GetRolesAsync(It.IsAny<ApplicationUser>()),
            Times.Never);
    }
}